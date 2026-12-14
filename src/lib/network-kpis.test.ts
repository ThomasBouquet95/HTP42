import { describe, expect, it } from "vitest";
import { buildNetworkKpis, type KpiMember, type KpiPayment, type KpiProject, type KpiStaffing } from "./network-kpis";

const member = (id: string, tier: string, o: Partial<KpiMember> = {}): KpiMember => ({
  id, name: id, status: "Active", tier, currency: "EUR", htp42DailyRate: null, ...o,
});
const staffing = (id: string, memberId: string, projectCode: string, o: Partial<KpiStaffing> = {}): KpiStaffing => ({
  id, memberId, projectCode, ratePerDay: 1000, currency: "EUR", fxToEur: 1, daysAllocated: 100,
  startDate: "2026-01-01", endDate: "2026-12-31", ...o,
});
const project = (id: string, code: string, type: string, o: Partial<KpiProject> = {}): KpiProject => ({
  id, code, name: code, type, currency: "EUR", fxToEur: 1, totalAmount: null, ...o,
});
const pay = (o: Partial<KpiPayment>): KpiPayment => ({
  direction: "Inflow", type: "Client", status: "Paid", projectId: "p1", invoiceDate: "2026-06-10",
  value: 1000, currency: "EUR", fxToEur: null, valueEur: null, ...o,
});

const base = {
  today: "2026-12-14",
  members: [member("a", "Platinum", { htp42DailyRate: 1200 }), member("b", "Gold"), member("c", "Guest"), member("d", "Silver", { status: "Inactive" })],
  projects: [project("p1", "AGX-1", "Time & Material", { totalAmount: 300000 }), project("p2", "FIX-1", "Fixed Price"), project("p3", "INT-1", "Time & Material")],
  payments: [] as KpiPayment[],
  clientRates: {} as Record<string, number>,
};

describe("network KPIs", () => {
  it("counts members on client missions per month, by tier, ignoring internal projects", () => {
    const k = buildNetworkKpis({
      ...base,
      staffings: [
        staffing("s1", "a", "AGX-1"),
        staffing("s2", "b", "FIX-1", { startDate: "2026-03-15", endDate: "2026-06-10" }),
        staffing("s3", "c", "INT-1"),
        staffing("s4", "a", "FIX-1"), // same member twice counts once
      ],
    });
    expect(k.months.map((m) => m.total)).toEqual([1, 1, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1]);
    expect(k.months[2].byTier).toMatchObject({ Platinum: 1, Gold: 1 });
    expect(k.activeThisMonth).toBe(1);
    expect(k.networkSize).toBe(3);
    expect(k.bench).toBe(2);
    expect(k.months[11].future).toBe(false);
  });

  it("works out the daily T&M margin from the best rate available", () => {
    const k = buildNetworkKpis({
      ...base,
      staffings: [
        staffing("s1", "a", "AGX-1"), // member rate 1,200 - cost 1,000
        staffing("s2", "b", "AGX-1", { ratePerDay: 800 }), // estimated: 300,000 / 200 days = 1,500
        staffing("s3", "c", "FIX-1"), // fixed price: not in the daily figure
      ],
    });
    expect(k.daily.rows.map((r) => [r.memberId, r.marginPerDay, r.source])).toEqual([
      ["b", 700, "Estimated (project total ÷ days)"],
      ["a", 200, "Member rate"],
    ]);
    expect(k.daily.marginPerDay).toBe(900);
    expect(k.daily.estimated).toBe(1);
    const withRate = buildNetworkKpis({ ...base, staffings: [staffing("s1", "a", "AGX-1")], clientRates: { s1: 1450 } });
    expect(withRate.daily.rows[0]).toMatchObject({ billedPerDay: 1450, marginPerDay: 450, source: "Client rate (retribution set-up)" });
  });

  it("flags a staffing with no way to price it, and leaves out staffings not running today", () => {
    const k = buildNetworkKpis({
      ...base,
      projects: [project("p1", "AGX-1", "Time & Material")],
      staffings: [staffing("s1", "b", "AGX-1"), staffing("s2", "c", "AGX-1", { endDate: "2026-11-30" })],
    });
    expect(k.daily.rows).toHaveLength(1);
    expect(k.daily.unpriced).toBe(1);
    expect(k.daily.marginPerDay).toBe(0);
  });

  it("totals the year to date by invoice date, leaving out rejected and cancelled payments", () => {
    const k = buildNetworkKpis({
      ...base,
      staffings: [],
      payments: [
        pay({ value: 10000 }),
        pay({ value: 4000, projectId: "p2" }),
        pay({ direction: "Outflow", type: "Subcontractor", value: 6000 }),
        pay({ direction: "Outflow", type: "Expense", value: 500 }),
        pay({ value: 999, status: "Canceled" }),
        pay({ value: 999, invoiceDate: "2025-12-31" }),
        pay({ value: 2000, currency: "USD", fxToEur: 0.9 }),
      ],
    });
    expect(k.money.revenue).toBe(15800);
    expect(k.money.overall).toBe(15800 - 6500);
    expect(k.money.tmMargin).toBe(10000 + 1800 - 6000);
  });
});
