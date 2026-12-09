// Search over the member directory: find the right person from what they do,
// not only from their name. Pure functions, used by the Partner network page.
//
// - Every word typed must be found somewhere on the member ("sas oncology"
//   finds the people who have both). "Quoted words" must appear together.
// - Case and accents are ignored ("herve" finds "Hervé").
// - Results are ranked: a hit in the name, skills or title counts for more than
//   a hit in the description.
// - For each result we say where it matched, so the list explains itself.

export type SearchField = { label: string; text: string; weight: number };

export type SearchHit = {
  score: number;
  // Where the search matched, other than the name/code shown on the row
  // anyway. Null when only the name matched.
  reason: { label: string; snippet: string } | null;
};

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

// Split a query into terms; "double quoted" parts stay together.
export function searchTerms(query: string): string[] {
  const terms: string[] = [];
  const re = /"([^"]+)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(normalize(query)))) {
    const t = (m[1] ?? m[2] ?? "").replace(/^[,;]+|[,;]+$/g, "").trim();
    if (t) terms.push(t);
  }
  return terms;
}

function snippetAround(text: string, at: number, length: number): string {
  const clean = text.replace(/\s+/g, " ");
  if (clean.length <= 90) return clean;
  const start = Math.max(0, at - 30);
  const end = Math.min(clean.length, at + length + 50);
  return `${start > 0 ? "…" : ""}${clean.slice(start, end).trim()}${end < clean.length ? "…" : ""}`;
}

// ---------------------------------------------------------------------------
// Forgiving matching: typos, word forms and related terms
// ---------------------------------------------------------------------------

// Edit distance with adjacent swaps counted as one edit ("recieve"), stopping
// early once it exceeds `max`.
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

// How many typos a word of this length may contain. Short words must be exact:
// one edit turns "sas" into "sap".
const typosAllowed = (len: number) => (len < 4 ? 0 : len <= 6 ? 1 : len <= 9 ? 2 : len <= 11 ? 3 : 4);

// A crude stem, enough to bring word forms together: architect / architecture /
// architectural, manage / management / managing, statistic(s) / statistical.
export function stem(word: string): string {
  let w = word;
  for (const suffix of ["isations", "izations", "isation", "ization", "ements", "ement", "ments", "ment", "ities", "ity", "ings", "ing", "ures", "ure", "ural", "ical", "ics", "ers", "er", "ors", "or", "ies", "es", "ed", "al", "ic", "s", "e", "y"]) {
    if (w.length - suffix.length >= 4 && w.endsWith(suffix)) {
      w = w.slice(0, -suffix.length);
      break;
    }
  }
  return w;
}

// Does a typed word match a word of the text loosely? Returns the quality of
// the match (higher is closer) or 0.
function looseWordMatch(term: string, word: string): number {
  if (term.length < 4 || word.length < 4) return 0;
  // Same root: "architectures" ~ "architect", "managing" ~ "management".
  const ts = stem(term);
  const ws = stem(word);
  if (ts === ws || (ts.length >= 5 && ws.startsWith(ts)) || (ws.length >= 5 && ts.startsWith(ws))) return 0.7;
  // Typos, against the whole word and against its start (someone typing a
  // misspelt beginning of a longer word).
  const max = typosAllowed(term.length);
  if (max === 0 || term[0] !== word[0]) return 0; // typos rarely hit the first letter; this cuts false matches
  const whole = editDistance(term, word, max);
  const head = word.length > term.length ? editDistance(term, word.slice(0, term.length), max) : max + 1;
  const stems = editDistance(ts, ws, typosAllowed(Math.min(ts.length, ws.length)));
  const d = Math.min(whole, head, stems <= typosAllowed(Math.min(ts.length, ws.length)) ? stems : max + 1);
  return d <= max ? 0.55 - 0.05 * d : 0;
}

// Related terms: what people type on the left, what profiles tend to say on the
// right. Each entry works in both directions within its group.
const RELATED_GROUPS: string[][] = [
  ["ai", "artificial intelligence", "genai", "generative ai", "llm", "machine learning", "ml", "agentic"],
  ["ml", "machine learning", "predictive modeling", "data science"],
  ["stats", "statistics", "statistical", "biostatistics", "biostatistician", "biometrics"],
  ["programming", "programmer", "developer", "development", "coding", "software"],
  ["standards", "cdisc", "sdtm", "adam", "usdm", "cdash", "define-xml"],
  ["cloud", "aws", "azure", "gcp", "kubernetes"],
  ["data engineering", "data pipelines", "dataops", "databricks", "snowflake", "airflow", "spark"],
  ["rwe", "rwd", "real-world evidence", "real-world data", "omop", "heor"],
  ["regulatory", "fda", "ema", "submission", "compliance", "gxp"],
  ["pm", "project management", "program management", "pmo", "programme management"],
  ["clinical operations", "clinops", "clinical trial management", "ctms", "monitoring"],
  ["data management", "cdm", "edc", "medidata", "data cleaning"],
  ["architecture", "architect", "solution design", "enterprise architecture"],
  ["graph", "neo4j", "knowledge graph", "cypher"],
  ["osb", "openstudybuilder", "open study builder"],
  ["safety", "pharmacovigilance", "pv", "meddra"],
  ["legal", "contract", "privacy", "gdpr", "law"],
  ["recruitment", "talent", "hr", "hiring", "staffing"],
  ["bi", "dashboard", "tableau", "data visualization", "qlik", "power bi", "reporting"],
  ["strategy", "strategic", "roadmap", "operating model"],
];
const RELATED = new Map<string, string[]>();
for (const group of RELATED_GROUPS) {
  for (const term of group) RELATED.set(term, [...new Set([...(RELATED.get(term) ?? []), ...group.filter((g) => g !== term)])]);
}
export const relatedTerms = (term: string): string[] => RELATED.get(term) ?? RELATED.get(stem(term)) ?? [];

type Prepared = SearchField & { norm: string; words: string[] };
type FieldMatch = { field: Prepared; at: number; length: number; quality: number };

// The best way `term` is found in one field: exactly, loosely (typo or word
// form), or not at all.
function matchInField(term: string, f: Prepared, allowLoose: boolean): FieldMatch | null {
  const at = f.norm.indexOf(term);
  if (at >= 0) {
    const wordStart = at === 0 || /[^a-z0-9]/.test(f.norm[at - 1]);
    return { field: f, at, length: term.length, quality: wordStart ? 1 : 0.6 };
  }
  if (!allowLoose || term.includes(" ")) return null;
  let best: FieldMatch | null = null;
  let pos = 0;
  for (const word of f.words) {
    const start = f.norm.indexOf(word, pos);
    pos = start >= 0 ? start + word.length : pos;
    const q = looseWordMatch(term, word);
    if (q > (best?.quality ?? 0)) best = { field: f, at: Math.max(0, start), length: word.length, quality: q };
  }
  return best;
}

// Returns null when the member does not match every term. A term is looked for
// exactly first, then with typos and word forms, then through related terms
// ("ml" finds "machine learning"); each step down counts for less.
export function searchMember(fields: SearchField[], terms: string[]): SearchHit | null {
  if (terms.length === 0) return { score: 0, reason: null };
  const prepared: Prepared[] = fields
    .filter((f) => f.text)
    .map((f) => {
      const norm = normalize(f.text).replace(/\s+/g, " ");
      return { ...f, norm, words: norm.split(/[^a-z0-9+#]+/).filter(Boolean) };
    });
  let score = 0;
  let reason: { label: string; snippet: string; value: number } | null = null;

  for (const term of terms) {
    let best: { m: FieldMatch; value: number } | null = null;
    const consider = (m: FieldMatch | null, factor: number) => {
      if (!m) return;
      const value = m.field.weight * m.quality * factor;
      if (!best || value > best.value) best = { m, value };
    };
    for (const f of prepared) consider(matchInField(term, f, true), 1);
    // Related terms only when the word itself was not found exactly.
    if (!best || (best as { m: FieldMatch }).m.quality < 0.6) {
      for (const alt of relatedTerms(term)) for (const f of prepared) consider(matchInField(alt, f, false), 0.4);
    }
    if (!best) return null;
    const found = best as { m: FieldMatch; value: number };
    score += found.value;
    if (found.m.field.label && (!reason || found.value > reason.value)) {
      reason = {
        label: found.m.field.label,
        snippet: snippetAround(found.m.field.text, found.m.at, found.m.length),
        value: found.value,
      };
    }
  }
  return { score, reason: reason ? { label: reason.label, snippet: reason.snippet } : null };
}
