// One way to write an amount across the portal: thousands separated by commas
// and always two decimals (1,234,567.00).
export function formatAmount(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// The same, followed by the currency code when there is one.
export function formatMoney(n: number | null | undefined, currency?: string | null): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${formatAmount(n)}${currency ? ` ${currency}` : ""}`;
}

// Read back what someone typed in an amount field: "144,000.50", "144 000,50"
// and "144000.5" all mean the same number. Returns null for an empty field and
// NaN for something that is not a number.
export function parseAmount(text: string): number | null {
  const t = text.replace(/[\s\u00a0']/g, "");
  if (!t) return null;
  let s = t;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    // Both present: the later one is the decimal mark.
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma > -1) {
    // Only commas: thousands separators unless it looks like a decimal ("12,5").
    const decimals = s.length - lastComma - 1;
    s = s.split(",").length === 2 && decimals !== 3 ? s.replace(",", ".") : s.replace(/,/g, "");
  }
  if (!/^-?\d*(\.\d*)?$/.test(s) || s === "" || s === "-" || s === ".") return Number.NaN;
  return Number(s);
}
