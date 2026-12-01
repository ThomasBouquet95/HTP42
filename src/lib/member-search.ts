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

// Returns null when the member does not match every term.
export function searchMember(fields: SearchField[], terms: string[]): SearchHit | null {
  if (terms.length === 0) return { score: 0, reason: null };
  const prepared = fields
    .filter((f) => f.text)
    .map((f) => ({ ...f, norm: normalize(f.text).replace(/\s+/g, " ") }));
  let score = 0;
  let reason: { label: string; snippet: string; weight: number } | null = null;
  for (const term of terms) {
    let best = 0;
    for (const f of prepared) {
      const at = f.norm.indexOf(term);
      if (at < 0) continue;
      // A hit at the start of a word is worth more than one inside a word.
      const wordStart = at === 0 || /[^a-z0-9]/.test(f.norm[at - 1]);
      const value = f.weight * (wordStart ? 1 : 0.6);
      if (value > best) best = value;
      if (f.label && (!reason || f.weight > reason.weight)) {
        reason = {
          label: f.label,
          snippet: snippetAround(f.text, at, term.length),
          weight: f.weight,
        };
      }
    }
    if (best === 0) return null;
    score += best;
  }
  return { score, reason: reason ? { label: reason.label, snippet: reason.snippet } : null };
}
