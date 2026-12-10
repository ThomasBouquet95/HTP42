import { describe, expect, it } from "vitest";
import { formatAmount, formatMoney, parseAmount } from "./format-number";

describe("amount formatting", () => {
  it("writes thousands with commas and two decimals", () => {
    expect(formatAmount(144000)).toBe("144,000.00");
    expect(formatAmount(1234567.891)).toBe("1,234,567.89");
    expect(formatAmount(0.5)).toBe("0.50");
    expect(formatAmount(null)).toBe("—");
    expect(formatMoney(24000, "EUR")).toBe("24,000.00 EUR");
    expect(formatMoney(24000, "")).toBe("24,000.00");
  });
  it("reads back what was typed", () => {
    expect(parseAmount("144,000.00")).toBe(144000);
    expect(parseAmount("144000")).toBe(144000);
    expect(parseAmount("1 234 567,89")).toBe(1234567.89);
    expect(parseAmount("1.234.567,89")).toBe(1234567.89);
    expect(parseAmount("12,5")).toBe(12.5);
    expect(parseAmount("12,500")).toBe(12500);
    expect(parseAmount("")).toBeNull();
    expect(Number.isNaN(parseAmount("abc") as number)).toBe(true);
    expect(Number.isNaN(parseAmount("12k") as number)).toBe(true);
  });
});
