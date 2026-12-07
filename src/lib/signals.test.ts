import { describe, it, expect } from "vitest";
import {
  applyRules,
  disclosuresFor,
  extractPostedContext,
  NOTES_MARKER,
  normalizeUrl,
  parseSignals,
  renderBrief,
  renderNotes,
  renderSignalItem,
  signalsWindow,
  type SignalItem,
} from "./signals";

const item = (o: Partial<SignalItem> = {}): SignalItem => ({
  category: "Regulation & policy",
  headline: "FDA issues draft guidance on AI in trials",
  source: "FDA",
  publishedDate: "2026-12-04",
  summary: "The agency published a draft.",
  whyItMatters: "Sets expectations for validation.",
  primaryUrl: "https://www.fda.gov/news/ai-guidance",
  evidenceUrl: "https://www.raps.org/news/fda-ai-draft",
  note: null,
  ...o,
});

describe("normalizeUrl", () => {
  it("strips www, trailing slash and lowercases", () => {
    expect(normalizeUrl("https://www.Reuters.com/Article/123/")).toBe("reuters.com/article/123");
  });
  it("treats http and https the same host+path", () => {
    expect(normalizeUrl("http://fda.gov/news")).toBe("fda.gov/news");
  });
  it("falls back for garbage input", () => {
    expect(normalizeUrl("not a url")).toBe("not a url");
  });
});

describe("signalsWindow", () => {
  it("covers the last 24 hours on a normal day", () => {
    const w = signalsWindow(new Date("2026-12-09T06:00:00Z")); // Wednesday
    expect(w.todayIso).toBe("2026-12-09");
    expect(w.startIso).toBe("2026-12-08");
    expect(w.todayLabel).toBe("Wednesday 9 December 2026".replace("Wednesday ", "Wednesday, "));
  });
  it("goes back to Friday on a Monday", () => {
    const w = signalsWindow(new Date("2026-12-07T06:00:00Z")); // Monday
    expect(w.startIso).toBe("2026-12-04");
    expect(w.description).toMatch(/since Friday 2026-12-04/);
  });
});

describe("parseSignals", () => {
  it("reads items, leads and skipped from the model's JSON, ignoring text around it", () => {
    const text = `Here you go:\n${JSON.stringify({
      items: [item(), { headline: "no url", whyItMatters: "x" }],
      unverifiedLeads: [{ title: "Rumoured deal", url: "https://example.com/a", note: "No release found" }],
      skipped: [{ title: "Market report", reason: "market report" }],
    })}\nDone.`;
    const p = parseSignals(text);
    expect(p.items).toHaveLength(1);
    expect(p.leads).toEqual([{ title: "Rumoured deal", url: "https://example.com/a", note: "No release found" }]);
    expect(p.skipped[0].reason).toBe("market report");
  });
  it("returns nothing for unparseable output", () => {
    expect(parseSignals("no json here").items).toEqual([]);
    expect(parseSignals("{ broken").items).toEqual([]);
  });
});

describe("applyRules", () => {
  const window = { startIso: "2026-12-04", todayIso: "2026-12-07" };
  it("keeps items dated inside the window", () => {
    const r = applyRules({ items: [item()], leads: [], skipped: [] }, window);
    expect(r.items).toHaveLength(1);
  });
  it("drops an item published before the window and says why", () => {
    const r = applyRules({ items: [item({ publishedDate: "2026-10-07" })], leads: [], skipped: [] }, window);
    expect(r.items).toEqual([]);
    expect(r.skipped[0].reason).toMatch(/published 2026-10-07, before the window/);
  });
  it("turns an item with no confirmed date into an unverified lead", () => {
    const r = applyRules({ items: [item({ publishedDate: "last week" })], leads: [], skipped: [] }, window);
    expect(r.items).toEqual([]);
    expect(r.leads[0].note).toMatch(/date not confirmed/i);
  });
  it("does not accept a second link on the same site as independent evidence", () => {
    const r = applyRules(
      { items: [item({ evidenceUrl: "https://fda.gov/other-page" })], leads: [], skipped: [] },
      window,
    );
    expect(r.items[0].evidenceUrl).toBeNull();
  });
  it("removes duplicates of the same primary source and caps the list at eight", () => {
    const many = Array.from({ length: 12 }, (_, i) => item({ primaryUrl: `https://fda.gov/n/${i}`, headline: `H${i}` }));
    const r = applyRules({ items: [item(), item(), ...many], leads: [], skipped: [] }, window);
    expect(r.items).toHaveLength(8);
    expect(r.items.filter((x) => x.primaryUrl === item().primaryUrl)).toHaveLength(1);
  });
});

describe("disclosures", () => {
  it("adds the right note for each name", () => {
    expect(disclosuresFor(item({ headline: "argenx adopts USDM" }))[0]).toMatch(/editor's employer/);
    expect(disclosuresFor(item({ summary: "QuantHealth raises a round" }))[0]).toMatch(/HTP42 project/);
    expect(disclosuresFor(item({ summary: "OpenStudyBuilder 2.0 released" }))[0]).toMatch(/service provider/);
    expect(disclosuresFor(item({ source: "Anthropic" }))[0]).toMatch(/prepared with Claude/);
    expect(disclosuresFor(item())).toEqual([]);
  });
});

describe("rendering", () => {
  it("renders an item with category, source, date, links and evidence", () => {
    const text = renderSignalItem(item());
    expect(text.split("\n")[0]).toBe("*[Regulation & policy] FDA issues draft guidance on AI in trials*");
    expect(text).toContain("FDA · 4 Dec 2026");
    expect(text).toContain("*Why it matters:* Sets expectations for validation.");
    expect(text).toContain("<https://www.fda.gov/news/ai-guidance> | Evidence: <https://www.raps.org/news/fda-ai-draft>");
  });
  it("says Single source when there is no second source, and shows notes and disclosures", () => {
    const text = renderSignalItem(item({ evidenceUrl: null, note: "Company-stated figures", source: "Anthropic" }));
    expect(text).toContain("| Evidence: Single source");
    expect(text).toContain("_Note: Company-stated figures_");
    expect(text).toContain("_Reported neutrally; this brief is prepared with Claude._");
  });
  it("heads the brief with the day and date", () => {
    expect(renderBrief("Monday, 7 December 2026", [item()]).split("\n")[0]).toBe(
      "📡 *Life Science Signals: Monday, 7 December 2026*",
    );
  });
  it("renders the notes message only when there is something to say", () => {
    expect(renderNotes([], [])).toBeNull();
    const notes = renderNotes(
      [{ title: "Rumoured deal", url: "https://example.com/a", note: "No release found" }],
      [{ title: "Market report", reason: "market report" }],
    )!;
    expect(notes.startsWith(NOTES_MARKER)).toBe(true);
    expect(notes).toContain("• Rumoured deal — No release found <https://example.com/a>");
    expect(notes).toContain("• Market report — market report");
  });
});

describe("extractPostedContext", () => {
  it("pulls every headline and source URL out of a posted brief", () => {
    const brief = renderBrief("Monday, 7 December 2026", [
      item(),
      item({ headline: "Veeva launches an AI agent", primaryUrl: "https://veeva.com/news/agent", evidenceUrl: null }),
    ]);
    const { headlines, urlKeys } = extractPostedContext([brief]);
    expect(headlines).toEqual(["FDA issues draft guidance on AI in trials", "Veeva launches an AI agent"]);
    expect(urlKeys.has("fda.gov/news/ai-guidance")).toBe(true);
    expect(urlKeys.has("veeva.com/news/agent")).toBe(true);
  });
  it("still understands the older one-post-per-item format", () => {
    const { headlines, urlKeys } = extractPostedContext(["*Some headline*\nbody\n🔗 <https://reuters.com/x/1|Reuters>"]);
    expect(headlines).toEqual(["Some headline"]);
    expect(urlKeys.has("reuters.com/x/1")).toBe(true);
  });
  it("leaves leads and skipped stories eligible for a later brief", () => {
    const notes = renderNotes([{ title: "Rumoured deal", url: "https://example.com/a", note: "x" }], [])!;
    const { headlines, urlKeys } = extractPostedContext([notes]);
    expect(headlines).toEqual([]);
    expect(urlKeys.size).toBe(0);
  });
  it("ignores empty messages, bare links and the quiet-day note", () => {
    const { headlines, urlKeys } = extractPostedContext([
      "",
      "   ",
      "🔗 https://reuters.com/x/1",
      "_No new signals today (Monday, 7 December 2026). Checked the usual sources._",
    ]);
    expect(headlines).toEqual([]);
    expect(urlKeys.size).toBe(1);
  });
});
