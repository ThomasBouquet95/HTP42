import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { cronSecretMatches } from "@/lib/cron-auth";
import { apiError } from "@/lib/errors";
import {
  extractPostedContext,
  fetchSignals,
  normalizeUrl,
  renderBrief,
  renderNotes,
  renderSignalItem,
  signalsWindow,
} from "@/lib/signals";
import { fetchRecentChannelTexts, postToSlack } from "@/lib/slack";
import { env } from "@/lib/env";

export const runtime = "nodejs";
// Web search + curation can take a while; give it headroom.
export const maxDuration = 300;

const RECENT_DAYS = 6; // how far back to read the channel to avoid repeats
const RECENT_LIMIT = 80; // cap on messages read back (newest first)
// Slack folds very long messages behind "Show more"; keep each post readable.
const MAX_POST_CHARS = 3500;

// The daily "Life Science Signals" brief → #life-science-signals. Claude
// researches the web against the editorial brief in lib/signals; this route
// removes anything already posted, then publishes one dated brief (plus a short
// notes message listing unverified leads and what was deliberately skipped).
async function run() {
  console.log("[cron] life-science-signals: start");
  if (!env.anthropicApiKey) {
    console.warn("[cron] life-science-signals: ANTHROPIC_API_KEY not set, skipping");
    return NextResponse.json({ ok: false, reason: "no anthropic key" });
  }
  if (!env.slackBotToken) {
    console.warn("[cron] life-science-signals: SLACK_BOT_TOKEN not set, skipping");
    return NextResponse.json({ ok: false, reason: "slack not configured" });
  }
  const channel = env.slackChannels.lifeScienceSignals;
  const window = signalsWindow();

  // Read the channel's recent history so the same story is not covered twice.
  // Best-effort: needs the channels:history scope on the bot; if absent this is
  // just [] and only in-batch dedup applies (nothing breaks).
  const recentTexts = await fetchRecentChannelTexts(channel, RECENT_DAYS, RECENT_LIMIT);
  const { headlines: recentHeadlines, urlKeys: recentUrlKeys } = extractPostedContext(recentTexts);
  console.log(
    `[cron] life-science-signals: window from ${window.startIso}, ${recentTexts.length} recent messages read, ` +
      `${recentUrlKeys.size} known URLs, ${recentHeadlines.length} known headlines`,
  );

  // A hard API error (unsupported tool/model, time-out) throws; a web-search
  // tool failure comes back in diagnostics so "nothing posted" is never silent.
  let result;
  try {
    result = await fetchSignals(window, recentHeadlines);
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error("[cron] life-science-signals: fetchSignals failed —", error);
    return NextResponse.json({ ok: false, reason: "signals_fetch_failed", error }, { status: 200 });
  }
  const { diagnostics } = result;
  if (diagnostics.searchError) {
    console.error(`[cron] life-science-signals: web search error "${diagnostics.searchError}"`);
  }
  console.log(
    `[cron] life-science-signals: ${diagnostics.searchResults} search results, ${diagnostics.pagesFetched} pages opened, ` +
      `${diagnostics.rawItems} items proposed, ${result.items.length} passed the rules, stop ${diagnostics.stopReason}`,
  );

  // Drop anything whose primary source was already posted recently.
  const items = result.items.filter((it) => !recentUrlKeys.has(normalizeUrl(it.primaryUrl)));
  const skippedKnown = result.items.length - items.length;
  if (skippedKnown > 0) {
    console.log(`[cron] life-science-signals: dropped ${skippedKnown} already-posted item(s)`);
  }

  let posted = 0;
  let slackError: string | null = null;
  const post = async (text: string) => {
    const r = await postToSlack(channel, text);
    if (!r.ok && !slackError) slackError = r.error ?? "unknown";
    return r.ok;
  };

  if (items.length > 0) {
    // One brief; split at item boundaries only if it would get too long.
    const chunks: (typeof items)[] = [[]];
    let size = 0;
    for (const it of items) {
      const len = renderSignalItem(it).length + 2;
      if (size + len > MAX_POST_CHARS && chunks[chunks.length - 1].length > 0) {
        chunks.push([]);
        size = 0;
      }
      chunks[chunks.length - 1].push(it);
      size += len;
    }
    for (let i = 0; i < chunks.length; i++) {
      const text =
        i === 0 ? renderBrief(window.todayLabel, chunks[i]) : chunks[i].map(renderSignalItem).join("\n\n");
      if (await post(text)) posted += chunks[i].length;
    }
    const notes = renderNotes(result.leads, result.skipped);
    if (notes && posted > 0) await post(notes);
  }

  // Quiet-day heartbeat: when nothing cleared the bar, still drop a short note so
  // the channel knows the bot ran and simply found nothing. Only on a GENUINELY
  // quiet day: not when the web search errored (a failure, not a quiet day), and
  // not when items were found but all already posted. Skipped if today's note
  // is already in the channel, so repeated runs don't spam it.
  let quietNote = false;
  const noteMarker = `No new signals today (${window.todayLabel})`;
  const alreadyNoted = recentTexts.some((t) => t.includes(noteMarker));
  if (items.length === 0 && skippedKnown === 0 && !diagnostics.searchError && !slackError && !alreadyNoted) {
    const leads = renderNotes(result.leads, []);
    const note =
      `_${noteMarker}. Checked the usual sources; nothing verified inside the window cleared the bar._` +
      (leads ? `\n\n${leads}` : "");
    quietNote = await post(note);
  }
  if (slackError) console.error(`[cron] life-science-signals: slack post error "${slackError}"`);

  console.log(
    `[cron] life-science-signals: done — ${items.length} item(s), posted ${posted}` +
      (quietNote ? " (+ quiet-day note)" : ""),
  );
  return NextResponse.json({
    ok: true,
    found: items.length,
    posted,
    quietNote,
    skippedAlreadyPosted: skippedKnown,
    proposedByModel: diagnostics.rawItems,
    unverifiedLeads: result.leads.length,
    skipped: result.skipped.length,
    recentMessagesRead: recentTexts.length,
    // Diagnostics so a "nothing posted" run is self-explanatory from the test button.
    searchResults: diagnostics.searchResults,
    pagesFetched: diagnostics.pagesFetched,
    searchError: diagnostics.searchError,
    slackError,
  });
}

// Daily Vercel cron. Protected by CRON_SECRET; an admin can also trigger it.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const hasHeader = !!request.headers.get("authorization");
  const authorized = cronSecretMatches(request.headers.get("authorization"));
  if (!authorized) {
    const session = await requireAdminSession();
    if (!session) {
      console.warn(
        `[cron] life-science-signals: rejected 403 — ${
          !secret
            ? "CRON_SECRET is not set on this deployment"
            : hasHeader
              ? "Authorization header did not match CRON_SECRET"
              : "no Authorization header and no admin session"
        }`,
      );
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }
  try {
    return await run();
  } catch (e) {
    console.error("[cron] life-science-signals: failed", e);
    return apiError(e, "post life-science signals");
  }
}

// Manual admin trigger (run now).
export async function POST() {
  const session = await requireAdminSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    return await run();
  } catch (e) {
    return apiError(e, "post life-science signals");
  }
}
