import { describe, expect, it } from "vitest";
import {
  addMonthsIso,
  allocationError,
  computeProject,
  computeReferral,
  feePerDay,
  fractionBefore,
  HTP42,
  normalizeAllocations,
  partnerMarginByRole,
  splitOpportunityMargin,
  UNASSIGNED,
  type ExpertInput,
} from "./retribution-model";

const expert = (o: Partial<ExpertInput> = {}): ExpertInput => ({
  staffingId: "s1",
  memberId: "m1",
  expertRateEur: 1000,
  clientRateEur: 1500,
  daysPlanned: 100,
  daysWorked: 20,
  plannedSourcingFraction: 1,
  workedDaysInSourcingWindow: 20,
  firstEngagement: false,
  ...o,
});
const amountOf = (lines: { share: string; recipient: string; amount: number }[], share: string, recipient: string) =>
  lines.filter((l) => l.share === share && l.recipient === recipient).reduce((s, l) => s + l.amount, 0);

describe("HTP42 fee", () => {
  it("is 5% of the expert price with a floor of 100 per day", () => {
    expect(feePerDay(1000)).toBe(100); // 5% = 50, floor applies
    expect(feePerDay(3000)).toBe(150);
  });
});

describe("time & material", () => {
  const setup = {
    shares: {
      selling: [{ memberId: "A", pct: 100 }],
      relationship: [{ memberId: "B", pct: 100 }],
      sourcing: [{ memberId: "C", pct: 100 }],
    },
  };
  it("splits the additional margin 50 / 25 / 25", () => {
    // per day: 1500 client - 1000 expert - 100 fee = 400 margin; 100 days = 40,000
    const r = computeProject({ kind: "tm", contractEur: null, experts: [expert()] }, setup);
    expect(r.projected.price).toBe(150000);
    expect(r.projected.expertCost).toBe(100000);
    expect(r.projected.fee).toBe(10000);
    expect(r.projected.margin).toBe(40000);
    expect(amountOf(r.projected.lines, "selling", "A")).toBe(20000);
    expect(amountOf(r.projected.lines, "relationship", "B")).toBe(10000);
    expect(amountOf(r.projected.lines, "sourcing", "C")).toBe(10000);
    // earned on the 20 days worked
    expect(r.earned.margin).toBe(8000);
    expect(amountOf(r.earned.lines, "selling", "A")).toBe(4000);
  });
  it("sends the sourcing share to HTP42 after the 12-month window", () => {
    const r = computeProject(
      { kind: "tm", contractEur: null, experts: [expert({ plannedSourcingFraction: 0.25, workedDaysInSourcingWindow: 0 })] },
      setup,
    );
    expect(amountOf(r.projected.lines, "sourcing", "C")).toBe(2500);
    expect(amountOf(r.projected.lines, "sourcing", HTP42)).toBe(7500);
    expect(amountOf(r.earned.lines, "sourcing", "C")).toBe(0);
    expect(amountOf(r.earned.lines, "sourcing", HTP42)).toBe(2000);
  });
  it("divides a share between several people and flags unassigned shares", () => {
    const r = computeProject(
      { kind: "tm", contractEur: null, experts: [expert()] },
      { shares: { selling: [{ memberId: "A", pct: 60 }, { memberId: "D", pct: 40 }] } },
    );
    expect(amountOf(r.projected.lines, "selling", "A")).toBe(12000);
    expect(amountOf(r.projected.lines, "selling", "D")).toBe(8000);
    expect(amountOf(r.projected.lines, "relationship", UNASSIGNED)).toBe(10000);
    expect(r.warnings.join(" ")).toMatch(/nobody assigned/);
  });
  it("uses a per-expert sourcing person when one is set", () => {
    const r = computeProject(
      { kind: "tm", contractEur: null, experts: [expert(), expert({ staffingId: "s2", memberId: "m2" })] },
      { shares: setup.shares, sourcingByStaffing: { s2: [{ memberId: "Z", pct: 100 }] } },
    );
    expect(amountOf(r.projected.lines, "sourcing", "C")).toBe(10000);
    expect(amountOf(r.projected.lines, "sourcing", "Z")).toBe(10000);
  });
  it("shares nothing when the margin is negative, and warns about a missing client rate", () => {
    const loss = computeProject({ kind: "tm", contractEur: null, experts: [expert({ clientRateEur: 1050 })] }, setup);
    expect(loss.projected.margin).toBe(-5000);
    expect(loss.projected.lines).toEqual([]);
    const missing = computeProject({ kind: "tm", contractEur: null, experts: [expert({ clientRateEur: null })] }, setup);
    expect(missing.warnings.join(" ")).toMatch(/no client day rate/);
  });
  it("leaves an expert without a client rate out, instead of showing a false loss", () => {
    const r = computeProject(
      { kind: "tm", contractEur: null, experts: [expert(), expert({ staffingId: "s2", clientRateEur: null })] },
      setup,
    );
    // Only the first expert counts: same figures as the single-expert case.
    expect(r.projected.expertCost).toBe(100000);
    expect(r.projected.margin).toBe(40000);
    expect(r.projected.days).toBe(100);
  });
  it("nets a loss-making expert against the others and gives them no sourcing share", () => {
    const r = computeProject(
      {
        kind: "tm",
        contractEur: null,
        experts: [expert(), expert({ staffingId: "s2", clientRateEur: 1000, daysPlanned: 100 })],
      },
      { shares: setup.shares, sourcingByStaffing: { s2: [{ memberId: "Z", pct: 100 }] } },
    );
    // 40,000 - 10,000 (the second expert only costs the fee) = 30,000
    expect(r.projected.margin).toBe(30000);
    expect(amountOf(r.projected.lines, "sourcing", "C")).toBe(7500);
    expect(amountOf(r.projected.lines, "sourcing", "Z")).toBe(0);
  });
  it("shares always add up to the margin", () => {
    const r = computeProject(
      {
        kind: "tm",
        contractEur: null,
        experts: [expert({ plannedSourcingFraction: 0.4 }), expert({ staffingId: "s2", clientRateEur: 1777, daysPlanned: 37 })],
      },
      { shares: { selling: [{ memberId: "A", pct: 33 }, { memberId: "B", pct: 33 }, { memberId: "C", pct: 34 }] } },
    );
    const total = r.projected.lines.reduce((s, l) => s + l.amount, 0);
    expect(Math.abs(total - r.projected.pool)).toBeLessThan(0.05);
  });
  it("counts a new expert's first day as an entry fee outside the split", () => {
    const r = computeProject({ kind: "tm", contractEur: null, experts: [expert({ firstEngagement: true })] }, setup);
    expect(r.projected.entryFee).toBe(1000);
    expect(r.projected.margin).toBe(40000);
  });
});

describe("fixed price", () => {
  const setup = {
    shares: {
      selling: [{ memberId: "A", pct: 100 }],
      relationship: [{ memberId: "B", pct: 100 }],
      delivery: [{ memberId: "E", pct: 100 }],
      sourcing: [{ memberId: "C", pct: 100 }],
    },
  };
  it("splits 40 / 20 / 30 / 10 and earns in proportion to the days worked", () => {
    // contract 200,000; cost 100 x 1000 = 100,000; fee 10,000; margin 90,000
    const r = computeProject({ kind: "fixed", contractEur: 200000, experts: [expert()] }, setup);
    expect(r.projected.margin).toBe(90000);
    expect(amountOf(r.projected.lines, "selling", "A")).toBe(36000);
    expect(amountOf(r.projected.lines, "relationship", "B")).toBe(18000);
    expect(amountOf(r.projected.lines, "delivery", "E")).toBe(27000);
    expect(amountOf(r.projected.lines, "sourcing", "C")).toBe(9000);
    // 20 of 100 days worked: price 40,000 - cost 20,000 - fee 2,000 = 18,000
    expect(r.earned.price).toBe(40000);
    expect(r.earned.margin).toBe(18000);
    expect(amountOf(r.earned.lines, "delivery", "E")).toBe(5400);
  });
});

describe("fixed price edge cases", () => {
  const setup = { shares: { selling: [{ memberId: "A", pct: 100 }] } };
  it("caps the earned price at the contract when more days are worked than planned", () => {
    const r = computeProject({ kind: "fixed", contractEur: 200000, experts: [expert({ daysWorked: 150, workedDaysInSourcingWindow: 150 })] }, setup);
    expect(r.earned.price).toBe(200000);
    expect(r.earned.margin).toBe(200000 - 150000 - 15000);
    expect(r.warnings.join(" ")).toMatch(/More days have been worked/);
  });
  it("earns nothing, and says why, when days are worked with none allocated", () => {
    const r = computeProject({ kind: "fixed", contractEur: 200000, experts: [expert({ daysPlanned: 0 })] }, setup);
    expect(r.earned.price).toBe(0);
    expect(r.earned.lines).toEqual([]);
    expect(r.warnings.join(" ")).toMatch(/none are allocated/);
  });
  it("splits the whole contract when nobody is staffed yet, with a warning", () => {
    const r = computeProject({ kind: "fixed", contractEur: 50000, experts: [] }, setup);
    expect(r.projected.margin).toBe(50000);
    expect(r.warnings.join(" ")).toMatch(/Nobody is staffed/);
  });
  it("flags an expert with no day rate", () => {
    const r = computeProject({ kind: "fixed", contractEur: 50000, experts: [expert({ expertRateEur: 0 })] }, setup);
    expect(r.projected.fee).toBe(10000); // 100 days at the minimum
    expect(r.warnings.join(" ")).toMatch(/no day rate/);
  });
});

describe("opportunity margin split", () => {
  it("uses the 5% fee when it is above the daily minimum", () => {
    // value 300,000, margin 60,000 -> expert cost 240,000 -> 5% = 12,000; 100 days x 100 = 10,000
    expect(splitOpportunityMargin(300000, 60000, 100)).toEqual({ htp42: 12000, partner: 48000, minimumApplied: true, usedMinimum: false });
  });
  it("uses the EUR 100 per day minimum when 5% is lower", () => {
    // 120 days at 1,200: cost 144,000 -> 5% = 7,200; minimum 12,000
    expect(splitOpportunityMargin(168000, 24000, 120)).toEqual({ htp42: 12000, partner: 12000, minimumApplied: true, usedMinimum: true });
  });
  it("falls back to 5% alone when no days are given, and says so", () => {
    expect(splitOpportunityMargin(168000, 24000, null)).toEqual({ htp42: 7200, partner: 16800, minimumApplied: false, usedMinimum: false });
  });
  it("never gives HTP42 more than the margin, and returns nothing without a margin", () => {
    expect(splitOpportunityMargin(100000, 5000, 200)).toEqual({ htp42: 5000, partner: 0, minimumApplied: true, usedMinimum: true });
    expect(splitOpportunityMargin(100000, null, 10)).toBeNull();
    expect(splitOpportunityMargin(100000, 0, 10)).toBeNull();
  });
});

describe("partner margin by role", () => {
  it("uses 50 / 25 / 25 for time & material and 40 / 20 / 30 / 10 for fixed price", () => {
    expect(partnerMarginByRole("Time & Material", 12000)!.map((r) => [r.label, r.amount])).toEqual([
      ["Selling", 6000],
      ["Relationship owner", 3000],
      ["Sourcing & staffing", 3000],
    ]);
    expect(partnerMarginByRole("Fixed Price", 10000)!.map((r) => [r.label, r.amount])).toEqual([
      ["Selling", 4000],
      ["Relationship owner", 2000],
      ["Delivery", 3000],
      ["Sourcing & staffing", 1000],
    ]);
    expect(partnerMarginByRole("", 10000)).toBeNull();
  });
});

describe("referral agreements", () => {
  it("splits the fee 40 / 20 / 40", () => {
    const r = computeReferral(10000, {
      sourcing: [{ memberId: "A", pct: 100 }],
      selling: [{ memberId: "B", pct: 50 }, { memberId: "C", pct: 50 }],
    });
    expect(r.htp42).toBe(2000);
    expect(amountOf(r.lines, "sourcing", "A")).toBe(4000);
    expect(amountOf(r.lines, "selling", "B")).toBe(2000);
    expect(amountOf(r.lines, "selling", "C")).toBe(2000);
  });
});

describe("allocations", () => {
  it("normalises to 100 and keeps at most three people", () => {
    const n = normalizeAllocations([
      { memberId: "A", pct: 1 },
      { memberId: "B", pct: 1 },
      { memberId: "A", pct: 5 },
      { memberId: "C", pct: 2 },
      { memberId: "D", pct: 9 },
    ]);
    expect(n.map((a) => a.memberId)).toEqual(["A", "B", "C"]);
    expect(n.reduce((s, a) => s + a.pct, 0)).toBeCloseTo(100);
  });
  it("explains what is wrong with a typed split", () => {
    expect(allocationError([{ memberId: "A", pct: 100 }])).toBeNull();
    expect(
      allocationError([{ memberId: "A", pct: 33.33 }, { memberId: "B", pct: 33.33 }, { memberId: "C", pct: 33.33 }]),
    ).toBeNull();
    expect(allocationError([{ memberId: "A", pct: 60 }, { memberId: "B", pct: 30 }])).toMatch(/90%/);
    expect(allocationError([{ memberId: "A", pct: 50 }, { memberId: "A", pct: 50 }])).toMatch(/twice/);
    expect(allocationError([{ memberId: "", pct: 100 }])).toMatch(/Choose a person/);
  });
});

describe("sourcing window", () => {
  it("adds months and measures the part of a staffing inside the window", () => {
    expect(addMonthsIso("2027-01-15", 12)).toBe("2028-01-15");
    expect(fractionBefore("2027-01-01", "2027-12-31", "2028-01-01")).toBe(1);
    expect(fractionBefore("2028-02-01", "2028-06-30", "2028-01-01")).toBe(0);
    expect(fractionBefore("2027-01-01", "2027-01-10", "2027-01-06")).toBeCloseTo(0.5);
    expect(fractionBefore(null, null, "2027-01-06")).toBe(1);
  });
});
