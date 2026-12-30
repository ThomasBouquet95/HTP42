import { describe, expect, it } from "vitest";
import {
  autoWeeks,
  buildStoredWeeks,
  effectiveWeeks,
  groupByMonth,
  overallStatus,
  parseStoredWeeks,
  upcomingMondays,
  weekLabel,
} from "./availability-weeks";

const today = "2026-12-30"; // a Wednesday
const mondays = upcomingMondays(today);

describe("week availability", () => {
  it("lists this week's Monday and the following ones, for twelve whole months", () => {
    const groups = groupByMonth(mondays.map((monday) => ({ monday })));
    expect(groups).toHaveLength(12);
    expect(mondays[mondays.length - 1]).toBe("2027-11-29");
    expect(groups.map((g) => g.year).slice(0, 2)).toEqual(["2026", "2027"]);
    expect(groups.map((g) => g.label).slice(0, 3)).toEqual(["Dec", "Jan", "Feb"]);
    expect(groups[1].weeks.map((w) => w.monday)).toEqual(["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"]);
    expect(mondays[0]).toBe("2026-12-28");
    expect(mondays[1]).toBe("2027-01-04");
    expect(weekLabel(mondays[1])).toBe("4 Jan");
  });

  it("guesses from staffings: full-time is busy, part-time partly, nothing free", () => {
    const auto = autoWeeks(mondays, [
      // 5 days a week for the four weeks of January
      { startDate: "2027-01-04", endDate: "2027-01-29", daysAllocated: 20, status: "In Progress" },
      // 2 days a week during February
      { startDate: "2027-02-01", endDate: "2027-02-26", daysAllocated: 8, status: "Not Started" },
      // finished work never counts
      { startDate: "2026-12-01", endDate: "2027-03-31", daysAllocated: 80, status: "Completed" },
    ]);
    expect(auto["2026-12-28"]).toBe("A");
    expect(auto["2027-01-04"]).toBe("N");
    expect(auto["2027-01-25"]).toBe("N");
    expect(auto["2027-02-01"]).toBe("P");
    expect(auto["2027-03-01"]).toBe("A");
    expect(auto["2027-06-21"]).toBe("A");
  });

  it("adds up parallel staffings and treats one without dates as half a week", () => {
    const two = autoWeeks(mondays, [
      { startDate: "2027-01-04", endDate: "2027-01-29", daysAllocated: 10, status: "In Progress" },
      { startDate: "2027-01-04", endDate: "2027-01-29", daysAllocated: 10, status: "In Progress" },
    ]);
    expect(two["2027-01-11"]).toBe("N");
    const open = autoWeeks(mondays, [{ startDate: null, endDate: null, daysAllocated: null, status: "In Progress" }]);
    expect(Object.values(open).every((v) => v === "P")).toBe(true);
  });

  it("remembers only the weeks that differ from the guess", () => {
    const auto = autoWeeks(mondays, [{ startDate: "2027-01-04", endDate: "2027-01-29", daysAllocated: 20, status: "In Progress" }]);
    const chosen = { ...auto, "2027-01-11": "A" as const };
    const { json, effective } = buildStoredWeeks(mondays, chosen, auto);
    const stored = parseStoredWeeks(json);
    expect(stored.overrides).toEqual({ "2027-01-11": "A" });
    expect(stored.snapshot).toEqual(effective);
    // The staffing later ends early: untouched weeks follow, the changed one stays.
    const later = effectiveWeeks(mondays, autoWeeks(mondays, []), stored.overrides);
    expect(later.every((w) => w.value === "A")).toBe(true);
    const extended = autoWeeks(mondays, [{ startDate: "2027-01-04", endDate: "2027-02-26", daysAllocated: 40, status: "In Progress" }]);
    const after = effectiveWeeks(mondays, extended, stored.overrides);
    expect(after.find((w) => w.monday === "2027-01-11")?.value).toBe("A");
    expect(after.find((w) => w.monday === "2027-02-01")?.value).toBe("N");
  });

  it("sums the next four weeks up in one word", () => {
    expect(overallStatus(["A", "A", "A", "A", "N"])).toBe("Available");
    expect(overallStatus(["N", "N", "N", "N", "A"])).toBe("Not available");
    expect(overallStatus(["A", "N", "A", "A"])).toBe("Partial");
  });

  it("ignores a damaged stored value", () => {
    expect(parseStoredWeeks("not json")).toEqual({ overrides: {}, snapshot: {} });
    expect(parseStoredWeeks('{"o":{"2027-01-04":"X","bad":"A"}}').overrides).toEqual({});
  });
});
