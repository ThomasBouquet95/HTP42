import Anthropic from "@anthropic-ai/sdk";
import { env } from "./env";

// "Life Science Signals": the daily research brief posted to #life-science-signals
// for the Clinical Data & AI Brief (HTP42 / HealthTech AI Crunch).
//
// Claude researches the web against a fixed brief (scope, search method,
// verification rules, exclusions) and returns structured items. This file then
// applies the rules that should not depend on the model's judgement:
//   - the publication date must fall inside the window, or the item is dropped;
//   - an item with no confirmed date, or a dead primary link, becomes a lead;
//   - "Single source" is decided from the links, not from the model's word;
//   - disclosures (argenx, QuantHealth, OpenStudyBuilder, Anthropic) are added
//     by rule, so one can never be forgotten.

export const SIGNAL_CATEGORIES = [
  "AI in clinical development",
  "Data platforms & standards",
  "RWD / RWE",
  "Regulation & policy",
  "AI providers",
  "Deals & vendors",
  "Research",
] as const;

export type SignalItem = {
  category: string;
  headline: string;
  source: string;
  publishedDate: string; // yyyy-mm-dd, as printed on the article
  summary: string;
  whyItMatters: string;
  primaryUrl: string;
  evidenceUrl: string | null; // an independent second source, if any
  note: string | null; // e.g. "Re-coverage of a 7 Oct launch", "Company-stated figures"
};
export type SignalLead = { title: string; url: string; note: string };
export type SignalSkipped = { title: string; reason: string };

export const MAX_ITEMS = 8;
const MAX_LEADS = 6;
const MAX_SKIPPED = 12;

// ---------------------------------------------------------------------------
// The window: the last 24 hours; on Mondays, since Friday 00:00 (Paris time).
// ---------------------------------------------------------------------------
export type SignalsWindow = {
  todayLabel: string; // "Monday, 7 December 2026"
  todayIso: string; // 2026-12-07 (Paris)
  startIso: string; // first publication date that counts (Paris)
  description: string; // for the model
};

const parisDate = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

export function signalsWindow(now: Date = new Date()): SignalsWindow {
  const todayIso = parisDate(now);
  const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", weekday: "long" }).format(now);
  const todayLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  const daysBack = weekday === "Monday" ? 3 : 1;
  const startIso = parisDate(new Date(now.getTime() - daysBack * 86_400_000));
  const description =
    weekday === "Monday"
      ? `since Friday ${startIso} 00:00 CET (the weekend window: Friday, Saturday, Sunday and today)`
      : `the last 24 hours (published on ${startIso} or ${todayIso}, CET)`;
  return { todayLabel, todayIso, startIso, description };
}

// ---------------------------------------------------------------------------
// The research brief
// ---------------------------------------------------------------------------
const SYSTEM_PROMPT = `You are the research assistant for "Clinical Data & AI Brief" (HTP42 / HealthTech AI Crunch), read by CIOs, CDOs, Heads of Clinical Data and Heads of Clinical Development in pharma and biotech. Each morning you research the web and hand the editor a short list of verified news items. The editor trusts your dates and links without re-checking them, so an item you could not verify is worse than no item.

## Scope, in priority order
1. AI and data in clinical development: trial design, recruitment and patient matching, data management, RBQM, EDC / eCOA / IRT, medical review, CSR and regulatory writing, safety and pharmacovigilance.
2. Clinical data platforms, standards and interoperability: CDISC (USDM, DDF, SDTM, ADaM, Biomedical Concepts), FHIR, OMOP, openEHR, EHDS, data mesh / lakehouse / sovereign AI.
3. Real-world data and evidence, external controls, target trial emulation.
4. Regulation and policy: FDA, EMA, MHRA, ICH (E6(R3), M11), EU AI Act, HIPAA, post-quantum cryptography and cybersecurity.
5. AI providers in health and life sciences: Anthropic, OpenAI, Google / DeepMind, Microsoft, AWS, NVIDIA, Perplexity. Report every provider in the same neutral tone, whoever it is.
6. Pharma and AI deals, and vendor launches (Veeva, Medidata, IQVIA, Oracle, Databricks, Snowflake, Palantir, Saama and similar).
7. Academic papers and preprints (npj Digital Medicine, JAMIA, Nature Medicine, Lancet Digital Health, Science Translational Medicine, medRxiv, arXiv cs.AI / cs.CL with a clinical focus).

Category labels to use, one per item: ${SIGNAL_CATEGORIES.map((c) => `"${c}"`).join(", ")}.

## How to search
- Run a separate search for each topic; a query that combines several topics returns generic results. Put the current month and year in queries, with news verbs such as "announces", "launches", "partnership", "guidance", "today", "this week".
- Go to primary sources as well as search results: company newsrooms, PR Newswire, Business Wire, GlobeNewswire, the FDA and EMA press and news pages, the Google Research / DeepMind, Anthropic and OpenAI blogs.
- Then the trade press: Fierce Biotech / Pharma / Healthcare, Endpoints, STAT, Applied Clinical Trials, Clinical Leader, Clinical Trials Arena, Healthcare Dive, PharmaShots, PharmExec, RAPS.
- You have a limited number of searches and page fetches. Cover scope areas 1 to 4 first, then 5 to 7. Spend fetches on confirming the items you intend to include, not on browsing.

## Verification, for every item you include
- Confirm the publication date on the article or release itself, by opening the page when the search result does not show it clearly. Search engines often surface old pages as if they were new. Report the date exactly as printed, as YYYY-MM-DD.
- Anything published before the window is out. If today's article re-covers older news, either skip it, or include it only when today's coverage adds something new and say so in "note" (for example "Launched 7 Oct; re-covered today with first customer results").
- Give a primary URL: the press release, the paper, the regulator's page or the company's own post. Where you can, add an independent second source (a different organisation reporting the same event) as the evidence URL. If there is none, leave evidenceUrl null.
- Use only URLs you actually saw in search results or opened. Never construct or guess a URL.
- Never invent figures, quotes or dates. When a number comes from the company or from a survey, say so in the sentence ("the company says...", "a vendor survey of 200 sponsors found...").
- If you only have an alert, a headline or a snippet and cannot find the primary release, it is an unverified lead, not an item.

## Leave out
- Market-size and forecast reports ("AI in clinical trials market to reach $X by 2032").
- Stock-price commentary, sponsored or advertorial content, webinars and event promotion, opinion pieces that contain no news.
- Pure discovery chemistry or consumer-health items, unless they involve clinical data or AI in development.
- Ordinary drug approvals, trial readouts, earnings, executive moves and funding rounds with no clinical-data or AI angle.
- Anything already posted in the channel (the user message lists recent headlines), including the same event under a different headline.

## Selection
Return at most ${MAX_ITEMS} items, the most important first. Fewer is fine, and none is fine on a quiet day: the test for each item is whether a head of clinical data or clinical development would brief their team or adjust a plan because of it. When two sources cover one event, it is one item.

## Writing
Professional, concise, analytical. Plain words; say who did what. Paraphrase: never reproduce more than 15 consecutive words from a source.
- headline: what happened, in plain words, no marketing language.
- summary: one or two sentences with the key facts or numbers.
- whyItMatters: one sentence, written for clinical data and AI leaders.

## Output
Return only one JSON object, with no text before or after it and no code fences:
{
  "items": [
    {
      "category": one of the category labels above,
      "headline": string,
      "source": string (the publisher of the primary URL, e.g. "FDA", "Veeva", "Nature Medicine"),
      "publishedDate": "YYYY-MM-DD" (as printed on the page),
      "summary": string,
      "whyItMatters": string,
      "primaryUrl": string,
      "evidenceUrl": string or null,
      "note": string or null (re-coverage, company-stated figures, preprint not peer reviewed, or other caveat)
    }
  ],
  "unverifiedLeads": [ { "title": string, "url": string, "note": string (what is missing) } ],
  "skipped": [ { "title": string, "reason": string (e.g. "market report", "re-coverage of 7 Oct launch", "published before the window") } ]
}
"skipped" is for things a reader might expect to see and you deliberately left out; keep it short.`;

// ---------------------------------------------------------------------------
// Helpers shared with the cron route (dedup against what was already posted)
// ---------------------------------------------------------------------------
export function normalizeUrl(u: string): string {
  try {
    const url = new URL(u);
    const host = url.host.replace(/^www\./i, "");
    const path = url.pathname.replace(/\/+$/, "");
    return `${host}${path}`.toLowerCase();
  } catch {
    return u.trim().toLowerCase();
  }
}

const hostOf = (u: string): string => {
  try {
    return new URL(u).host.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
};

export const NOTES_MARKER = "🗂️ *Research notes*";
const BRIEF_MARKER = "📡";

// Pull the headlines and source-URL keys out of recent Slack messages so the
// same story is not posted twice. Understands the brief format (one message,
// each item headed `*[Category] Headline*`) and the older one-post-per-item
// format (`*Headline*` on the first line).
export function extractPostedContext(texts: string[]): {
  headlines: string[];
  urlKeys: Set<string>;
} {
  const headlines: string[] = [];
  const urlKeys = new Set<string>();
  for (const raw of texts) {
    const text = typeof raw === "string" ? raw : "";
    if (!text.trim()) continue;
    // The notes message lists leads and skipped stories: those were NOT
    // published, so they must stay eligible for a later brief.
    if (text.trimStart().startsWith(NOTES_MARKER)) continue;

    const lines = text.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
    const itemHeadlines = lines
      .map((l) => /^\*\[[^\]]+\]\s*(.+?)\*$/.exec(l)?.[1]?.trim())
      .filter((h): h is string => !!h);
    if (itemHeadlines.length > 0) {
      headlines.push(...itemHeadlines);
    } else if (lines[0]) {
      const first = lines[0].replace(/[*_]/g, "").trim();
      if (first && !/^🔗/.test(first) && !first.startsWith(BRIEF_MARKER) && !/^No new signals/i.test(first)) {
        headlines.push(first);
      }
    }
    // Any URL, whether bare or inside Slack's <...> / <...|label> wrapping.
    for (const m of text.matchAll(/https?:\/\/[^\s|>]+/g)) urlKeys.add(normalizeUrl(m[0]));
  }
  return { headlines, urlKeys };
}

// ---------------------------------------------------------------------------
// Parsing and rule-based checks
// ---------------------------------------------------------------------------
const str = (o: Record<string, unknown>, ...keys: string[]): string => {
  for (const k of keys) if (typeof o[k] === "string" && (o[k] as string).trim()) return (o[k] as string).trim();
  return "";
};
const isHttp = (u: string) => /^https?:\/\/\S+$/i.test(u);

export type ParsedSignals = { items: SignalItem[]; leads: SignalLead[]; skipped: SignalSkipped[] };

export function parseSignals(text: string): ParsedSignals {
  const empty: ParsedSignals = { items: [], leads: [], skipped: [] };
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return empty;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return empty;
  }
  const list = (v: unknown) => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Record<string, unknown>[]) : []);

  const items: SignalItem[] = [];
  for (const o of list(data.items)) {
    const headline = str(o, "headline");
    const primaryUrl = str(o, "primaryUrl", "primary_url", "sourceUrl", "url");
    const whyItMatters = str(o, "whyItMatters", "why_it_matters");
    if (!headline || !whyItMatters || !isHttp(primaryUrl)) continue;
    const evidence = str(o, "evidenceUrl", "evidence_url");
    const category = str(o, "category");
    items.push({
      category: (SIGNAL_CATEGORIES as readonly string[]).includes(category) ? category : category || "News",
      headline,
      source: str(o, "source", "sourceName") || hostOf(primaryUrl),
      publishedDate: str(o, "publishedDate", "published_date", "date"),
      summary: str(o, "summary", "whatHappened"),
      whyItMatters,
      primaryUrl,
      evidenceUrl: isHttp(evidence) ? evidence : null,
      note: str(o, "note") || null,
    });
  }
  const leads: SignalLead[] = list(data.unverifiedLeads ?? data.unverified_leads)
    .map((o) => ({ title: str(o, "title", "headline"), url: str(o, "url"), note: str(o, "note") }))
    .filter((l) => l.title && isHttp(l.url));
  const skipped: SignalSkipped[] = list(data.skipped)
    .map((o) => ({ title: str(o, "title", "headline"), reason: str(o, "reason") }))
    .filter((s) => s.title);
  return { items, leads, skipped };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Apply the window and source rules. Deterministic: the model's own claim that
// an item is "new" or "verified" is not taken on trust.
export function applyRules(parsed: ParsedSignals, window: Pick<SignalsWindow, "startIso" | "todayIso">): ParsedSignals {
  const items: SignalItem[] = [];
  const leads = [...parsed.leads];
  const skipped = [...parsed.skipped];
  const seen = new Set<string>();
  for (const raw of parsed.items) {
    const key = normalizeUrl(raw.primaryUrl);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!ISO_DATE.test(raw.publishedDate)) {
      leads.push({ title: raw.headline, url: raw.primaryUrl, note: "Publication date not confirmed." });
      continue;
    }
    if (raw.publishedDate < window.startIso) {
      skipped.push({ title: raw.headline, reason: `published ${raw.publishedDate}, before the window` });
      continue;
    }
    if (raw.publishedDate > window.todayIso) {
      leads.push({ title: raw.headline, url: raw.primaryUrl, note: `Dated in the future (${raw.publishedDate}).` });
      continue;
    }
    // A second link on the same site is not an independent source.
    const independent = raw.evidenceUrl && hostOf(raw.evidenceUrl) && hostOf(raw.evidenceUrl) !== hostOf(raw.primaryUrl);
    items.push({ ...raw, evidenceUrl: independent ? raw.evidenceUrl : null });
  }
  return { items: items.slice(0, MAX_ITEMS), leads, skipped };
}

// Disclosures the brief always carries when an item touches these names.
export function disclosuresFor(it: Pick<SignalItem, "headline" | "summary" | "source" | "primaryUrl" | "whyItMatters">): string[] {
  const text = `${it.headline} ${it.summary} ${it.source} ${it.whyItMatters} ${it.primaryUrl}`;
  const out: string[] = [];
  if (/argenx/i.test(text)) out.push("Disclosure: argenx is the editor's employer.");
  if (/quanthealth/i.test(text)) out.push("Disclosure: QuantHealth is an HTP42 project.");
  if (/openstudybuilder|open study builder|osb alliance/i.test(text)) {
    out.push("Disclosure: HTP42 is a service provider for OpenStudyBuilder / the OSB Alliance.");
  }
  if (/anthropic|\bclaude\b/i.test(text)) out.push("Reported neutrally; this brief is prepared with Claude.");
  return out;
}

// A primary link that does not open is not a verified source. Only a clear
// "gone" answer counts (404 / 410 or an unknown host): many publishers refuse
// automated requests with 403, which says nothing about the page.
async function linkIsDead(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(7000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; link-check)" },
    });
    await res.body?.cancel().catch(() => {});
    return res.status === 404 || res.status === 410;
  } catch (e) {
    const code = (e as { cause?: { code?: string } })?.cause?.code;
    return code === "ENOTFOUND";
  }
}

export async function dropDeadLinks(parsed: ParsedSignals): Promise<ParsedSignals> {
  const dead = await Promise.all(parsed.items.map((it) => linkIsDead(it.primaryUrl)));
  const items: SignalItem[] = [];
  const leads = [...parsed.leads];
  parsed.items.forEach((it, i) => {
    if (dead[i]) leads.push({ title: it.headline, url: it.primaryUrl, note: "The primary link did not open." });
    else items.push(it);
  });
  return { items, leads, skipped: parsed.skipped };
}

// ---------------------------------------------------------------------------
// The research run
// ---------------------------------------------------------------------------
// Server tools, current variants (dynamic filtering). Web fetch lets the model
// open an article to confirm its publication date instead of trusting a snippet.
const TOOLS = [
  { type: "web_search_20260318", name: "web_search", max_uses: 10 },
  { type: "web_fetch_20260318", name: "web_fetch", max_uses: 6, max_content_tokens: 6000 },
];
const MODEL = "claude-opus-5-5";

// Two request set-ups. The first is the intended one. The second is the set-up
// this bot ran on before (search only, earlier model): it is used only if the
// API rejects the first as a bad request, so a parameter the account does not
// accept costs the brief some depth rather than the whole day's post.
type RunConfig = { label: string; request: Record<string, unknown> };
const PRIMARY: RunConfig = {
  label: "primary",
  request: {
    model: MODEL,
    max_tokens: 32_000,
    // Thinking is adaptive on this model. "medium" is its default depth and
    // keeps a run of ten searches inside the time budget.
    output_config: { effort: "medium" },
    tools: TOOLS,
    // If a safety classifier declines the request, let the API re-run it on
    // the default fallback model instead of returning nothing.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  },
};
const SAFE: RunConfig = {
  label: "fallback set-up",
  request: {
    model: "claude-sonnet-4-6",
    max_tokens: 16_000,
    tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 8 }],
  },
};
// The cron route may run for 300s; leave room for link checks and Slack posts.
const RESEARCH_BUDGET_MS = 255_000;
const MAX_RESUMES = 4;

export type SignalsResult = ParsedSignals & {
  // Why there might be no items, for logging / the in-app test button.
  diagnostics: {
    searchError: string | null; // web-search tool error_code, if any
    searchResults: number; // how many web results came back
    pagesFetched: number;
    textChars: number; // length of the model's text output we parsed
    stopReason: string | null;
    rawItems: number; // items before the window / link rules
  };
};

type Block = Record<string, unknown>;

// One research run: send the request, and resume while the server-side tool
// loop reports it paused. Returns every content block from every response.
async function research(
  client: Anthropic,
  config: RunConfig,
  initial: Array<{ role: "user" | "assistant"; content: unknown }>,
  deadline: number,
): Promise<{ content: Block[]; stopReason: string | null }> {
  const messages = [...initial];
  const content: Block[] = [];
  let stopReason: string | null = null;
  let container: string | undefined;
  for (let attempt = 0; attempt <= MAX_RESUMES; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining < 15_000) throw new Error("The research ran out of time before finishing.");
    // Streaming keeps bytes flowing during the long server-side search loop, so
    // no intermediary closes an idle connection; finalMessage() collects it.
    const stream = client.beta.messages.stream(
      {
        ...config.request,
        system: SYSTEM_PROMPT,
        messages,
        // Web tools run in a server-side container; a resumed turn must name it.
        ...(container ? { container } : {}),
      } as unknown as Parameters<typeof client.beta.messages.stream>[0],
      { timeout: remaining, maxRetries: 0 },
    );
    const response = await stream.finalMessage();
    content.push(...(response.content as unknown as Block[]));
    stopReason = response.stop_reason ?? null;
    const c = (response as unknown as { container?: { id?: string } | null }).container?.id;
    if (c) container = c;
    // Paused: send the turn back unchanged and the server resumes where it left off.
    if (response.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: response.content });
  }
  return { content, stopReason };
}

export async function fetchSignals(window: SignalsWindow, recentHeadlines: string[] = []): Promise<SignalsResult> {
  const diagnostics: SignalsResult["diagnostics"] = {
    searchError: null,
    searchResults: 0,
    pagesFetched: 0,
    textChars: 0,
    stopReason: null,
    rawItems: 0,
  };
  if (!env.anthropicApiKey) {
    return { items: [], leads: [], skipped: [], diagnostics: { ...diagnostics, searchError: "no_api_key" } };
  }
  const client = new Anthropic({ apiKey: env.anthropicApiKey });
  const deadline = Date.now() + RESEARCH_BUDGET_MS;

  const avoid =
    recentHeadlines.length > 0
      ? `\n\nAlready posted in the channel over the last few days. Do not repeat these, nor the same event under another headline:\n- ${recentHeadlines.slice(0, 80).join("\n- ")}`
      : "";
  const messages: Array<{ role: "user" | "assistant"; content: unknown }> = [
    {
      role: "user",
      content:
        `Today is ${window.todayLabel} (${window.todayIso}). The window is ${window.description}. ` +
        `An item counts only if its publication date is ${window.startIso} or later.\n\n` +
        `Research the scope and return the JSON object described in your instructions.` +
        avoid,
    },
  ];

  let run: Awaited<ReturnType<typeof research>>;
  try {
    run = await research(client, PRIMARY, messages, deadline);
  } catch (e) {
    if (!(e instanceof Anthropic.BadRequestError)) throw e;
    console.error(`[signals] the API rejected the ${PRIMARY.label} request (${e.message}); retrying with the ${SAFE.label}`);
    run = await research(client, SAFE, [messages[0]], deadline);
  }
  const { content } = run;
  diagnostics.stopReason = run.stopReason;
  if (run.stopReason === "pause_turn") throw new Error("The research did not finish (still paused after several resumes).");
  if (run.stopReason === "refusal") throw new Error("The model declined the research request.");

  // Tool failures come back as a result BLOCK with an error_code (HTTP 200), not
  // as a thrown error, so read them explicitly instead of silently seeing zero.
  for (const b of content) {
    const c = b.content;
    const errorCode = c && typeof c === "object" && !Array.isArray(c) ? (c as Block).error_code : undefined;
    if (b.type === "web_search_tool_result") {
      if (Array.isArray(c)) diagnostics.searchResults += c.length;
      else if (errorCode) diagnostics.searchError = String(errorCode);
    } else if (b.type === "web_fetch_tool_result" && !errorCode) {
      diagnostics.pagesFetched += 1;
    }
  }

  // The JSON is in the last text the model wrote (earlier text blocks, if any,
  // are short remarks between searches).
  const texts = content.filter((b) => b.type === "text" && typeof b.text === "string").map((b) => b.text as string);
  const text = [...texts].reverse().find((t) => t.includes('"items"')) ?? texts.join("\n");
  diagnostics.textChars = text.length;

  const parsed = parseSignals(text);
  diagnostics.rawItems = parsed.items.length;
  const checked = await dropDeadLinks(applyRules(parsed, window));
  return { ...checked, diagnostics };
}

// ---------------------------------------------------------------------------
// Slack rendering
// ---------------------------------------------------------------------------
const prettyDate = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
};
// Slack mrkdwn: keep stray formatting characters in titles from breaking the bold.
const clean = (s: string) => s.replace(/[*_`<>]/g, "").replace(/\s+/g, " ").trim();

export function renderSignalItem(it: SignalItem): string {
  const lines = [
    `*[${clean(it.category)}] ${clean(it.headline)}*`,
    `${clean(it.source)} · ${prettyDate(it.publishedDate)}`,
  ];
  if (it.summary) lines.push(it.summary.trim());
  lines.push(`*Why it matters:* ${it.whyItMatters.trim()}`);
  if (it.note) lines.push(`_Note: ${clean(it.note)}_`);
  for (const d of disclosuresFor(it)) lines.push(`_${d}_`);
  lines.push(`<${it.primaryUrl}> | Evidence: ${it.evidenceUrl ? `<${it.evidenceUrl}>` : "Single source"}`);
  return lines.join("\n");
}

// The brief: a dated header followed by the items, most important first.
export function renderBrief(todayLabel: string, items: SignalItem[]): string {
  return [`${BRIEF_MARKER} *Life Science Signals: ${todayLabel}*`, ...items.map(renderSignalItem)].join("\n\n");
}

// Leads and skipped stories, posted as a second, quieter message. Null when
// there is nothing to say.
export function renderNotes(leads: SignalLead[], skipped: SignalSkipped[]): string | null {
  if (leads.length === 0 && skipped.length === 0) return null;
  const lines = [NOTES_MARKER];
  if (leads.length) {
    lines.push("*Unverified leads*");
    for (const l of leads.slice(0, MAX_LEADS)) lines.push(`• ${clean(l.title)}${l.note ? ` — ${clean(l.note)}` : ""} <${l.url}>`);
  }
  if (skipped.length) {
    lines.push("*Skipped*");
    for (const s of skipped.slice(0, MAX_SKIPPED)) lines.push(`• ${clean(s.title)}${s.reason ? ` — ${clean(s.reason)}` : ""}`);
  }
  return lines.join("\n");
}
