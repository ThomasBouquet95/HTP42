// The 2027 incentive model, as pure functions (no I/O) so it can be tested and
// reused by the admin pages and the Partner finance view.
//
// Every amount here is in EUR.
//
//   price            what the client pays
//   - expert cost    expert day rate x days
//   - HTP42 fee      5% of the expert price, at least EUR 100 per expert day
//   = additional margin, split between the partners by role:
//
//   Time & material   Selling 50 / Relationship owner 25 / Sourcing & staffing 25
//   Fixed price       Selling 40 / Relationship owner 20 / Delivery 30 / Sourcing & staffing 10
//   Referral fee      Sourcing & framing 40 / HTP42 20 / Selling & door opening 40
//
// A share goes to one person by default and can be divided between up to three.
// The sourcing share of an expert is paid for 12 months from that expert's
// first engagement with HTP42 (on any project); after that it goes to HTP42.
// A new expert's first day is an entry fee to HTP42, shown separately and not
// part of the split.

export const HTP42_FEE_RATE = 0.05;
export const HTP42_FEE_MIN_PER_DAY_EUR = 100;
export const MAX_PEOPLE_PER_SHARE = 3;
export const SOURCING_MONTHS = 12;

export type ShareKey = "selling" | "relationship" | "delivery" | "sourcing";
export type ProjectKind = "tm" | "fixed";

export const SHARE_LABELS: Record<ShareKey, string> = {
  selling: "Selling",
  relationship: "Relationship owner",
  delivery: "Delivery",
  sourcing: "Sourcing & staffing",
};

export const SHARE_HELP: Record<ShareKey, string> = {
  selling: "The partner responsible for securing the project.",
  relationship: "The partner responsible for managing and growing the client relationship.",
  delivery: "The partner or expert accountable for the project's outcome.",
  sourcing: "The partner responsible for sourcing and staffing the expert, for 12 months from the expert's first engagement.",
};

// Percent of the additional margin per role.
export const SPLITS: Record<ProjectKind, Partial<Record<ShareKey, number>>> = {
  tm: { selling: 50, relationship: 25, sourcing: 25 },
  fixed: { selling: 40, relationship: 20, delivery: 30, sourcing: 10 },
};
export const shareKeysFor = (kind: ProjectKind): ShareKey[] =>
  (["selling", "relationship", "delivery", "sourcing"] as ShareKey[]).filter((k) => SPLITS[kind][k] != null);

// One person's part of a share, in percent of that share (the parts add to 100).
export type Allocation = { memberId: string; pct: number };

export type ProjectSetup = {
  // Client department the project belongs to (drives the default relationship owner).
  departmentId?: string;
  shares: Partial<Record<ShareKey, Allocation[]>>;
  // Sourcing can differ per expert; when absent the project-level sourcing share applies.
  sourcingByStaffing?: Record<string, Allocation[]>;
  // Client day rate per staffing, in the project's currency (time & material).
  clientRates?: Record<string, number>;
};

export type ExpertInput = {
  staffingId: string;
  memberId: string;
  expertRateEur: number;
  // Client day rate in EUR; null when not set yet (time & material needs it).
  clientRateEur: number | null;
  daysPlanned: number;
  daysWorked: number;
  // Part of the planned days that falls inside the 12-month sourcing window (0..1).
  plannedSourcingFraction: number;
  // Worked days that fall inside the sourcing window.
  workedDaysInSourcingWindow: number;
  // True when this staffing is the expert's first engagement with HTP42.
  firstEngagement: boolean;
};

export type ProjectInput = {
  kind: ProjectKind;
  // Fixed price: the contract amount in EUR.
  contractEur: number | null;
  experts: ExpertInput[];
};

// The calculation inputs for a project's experts, from the rows the pages show
// (client rates are in the project's currency there; converted to EUR here).
export function toExpertInputs(
  experts: (Omit<ExpertInput, "clientRateEur"> & { clientRate: number | null })[],
  fxToEur: number,
): ExpertInput[] {
  return experts.map((e) => ({
    staffingId: e.staffingId,
    memberId: e.memberId,
    expertRateEur: e.expertRateEur,
    clientRateEur: e.clientRate != null ? e.clientRate * fxToEur : null,
    daysPlanned: e.daysPlanned,
    daysWorked: e.daysWorked,
    plannedSourcingFraction: e.plannedSourcingFraction,
    workedDaysInSourcingWindow: e.workedDaysInSourcingWindow,
    firstEngagement: e.firstEngagement,
  }));
}

export const HTP42 = "HTP42";
export const UNASSIGNED = "";

export type ResultLine = {
  share: ShareKey;
  // A member id, HTP42 (sourcing after 12 months) or UNASSIGNED (nobody set).
  recipient: string;
  amount: number;
};

export type Scenario = {
  days: number;
  price: number;
  expertCost: number;
  fee: number;
  // Price - expert cost - fee. Can be negative; nothing is shared out then.
  margin: number;
  // What is actually split (margin, never below zero).
  pool: number;
  shares: Record<string, number>; // amount per share key
  lines: ResultLine[];
  entryFee: number;
};

export type ProjectResult = {
  projected: Scenario;
  earned: Scenario;
  warnings: string[];
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function feePerDay(expertRateEur: number): number {
  return Math.max(expertRateEur * HTP42_FEE_RATE, HTP42_FEE_MIN_PER_DAY_EUR);
}

// Keep at most three people with a positive part, and make the parts add to 100.
export function normalizeAllocations(input: Allocation[] | undefined): Allocation[] {
  const seen = new Set<string>();
  const clean: Allocation[] = [];
  for (const a of input ?? []) {
    if (!a || !a.memberId || seen.has(a.memberId)) continue;
    const pct = Number(a.pct);
    if (!Number.isFinite(pct) || pct <= 0) continue;
    seen.add(a.memberId);
    clean.push({ memberId: a.memberId, pct });
    if (clean.length >= MAX_PEOPLE_PER_SHARE) break;
  }
  const total = clean.reduce((s, a) => s + a.pct, 0);
  if (total <= 0) return [];
  return clean.map((a) => ({ memberId: a.memberId, pct: (a.pct / total) * 100 }));
}

// Why a set of parts is not acceptable as typed (null when fine). Used by forms
// and by the API, before normalising.
export function allocationError(input: Allocation[]): string | null {
  const rows = input.filter((a) => a.memberId || a.pct);
  if (rows.length === 0) return null;
  if (rows.length > MAX_PEOPLE_PER_SHARE) return `A share can go to at most ${MAX_PEOPLE_PER_SHARE} people.`;
  if (rows.some((a) => !a.memberId)) return "Choose a person for each line.";
  if (new Set(rows.map((a) => a.memberId)).size !== rows.length) return "The same person appears twice.";
  if (rows.some((a) => !(a.pct > 0))) return "Each person needs a percentage above 0.";
  const total = rows.reduce((s, a) => s + a.pct, 0);
  // A little slack so thirds typed as 33.33 / 33.33 / 33.33 are accepted; the
  // parts are scaled to exactly 100 when saved.
  if (Math.abs(total - 100) > 0.1) return `The percentages add up to ${round2(total)}%, not 100%.`;
  return null;
}

function distribute(share: ShareKey, amount: number, allocations: Allocation[], lines: ResultLine[]) {
  if (amount === 0) return;
  const parts = normalizeAllocations(allocations);
  if (parts.length === 0) {
    lines.push({ share, recipient: UNASSIGNED, amount });
    return;
  }
  for (const p of parts) lines.push({ share, recipient: p.memberId, amount: (amount * p.pct) / 100 });
}

function mergeLines(lines: ResultLine[]): ResultLine[] {
  const map = new Map<string, ResultLine>();
  for (const l of lines) {
    const key = `${l.share}|${l.recipient}`;
    const hit = map.get(key);
    if (hit) hit.amount += l.amount;
    else map.set(key, { ...l });
  }
  return [...map.values()].map((l) => ({ ...l, amount: round2(l.amount) })).filter((l) => l.amount !== 0);
}

function scenario(input: ProjectInput, setup: ProjectSetup, mode: "projected" | "earned"): Scenario {
  const daysOf = (e: ExpertInput) => Math.max(0, mode === "projected" ? e.daysPlanned : e.daysWorked);
  const counted = input.kind === "tm" ? input.experts.filter((e) => e.clientRateEur != null) : input.experts;
  const totalDays = counted.reduce((s, e) => s + daysOf(e), 0);
  const plannedDays = counted.reduce((s, e) => s + Math.max(0, e.daysPlanned), 0);

  let expertCost = 0;
  let fee = 0;
  let entryFee = 0;
  let price = 0;
  // Per expert: how much of the sourcing pool they carry, and what part of it
  // is still inside their 12-month window.
  const weights: { e: ExpertInput; weight: number; inWindow: number }[] = [];

  for (const e of input.experts) {
    // Time & material: an expert with no client day rate has no price yet.
    // Counting their cost against a price of zero would show a false loss, so
    // they are left out entirely (and flagged) until the rate is set.
    if (input.kind === "tm" && e.clientRateEur == null) continue;
    const days = daysOf(e);
    const cost = e.expertRateEur * days;
    const f = feePerDay(e.expertRateEur) * days;
    expertCost += cost;
    fee += f;
    if (e.firstEngagement && days >= 1) entryFee += e.expertRateEur;
    const inWindow =
      days <= 0
        ? 0
        : mode === "projected"
          ? Math.min(1, Math.max(0, e.plannedSourcingFraction))
          : Math.min(1, Math.max(0, e.workedDaysInSourcingWindow / days));
    if (input.kind === "tm") {
      const p = (e.clientRateEur ?? 0) * days;
      price += p;
      weights.push({ e, weight: e.clientRateEur == null ? 0 : Math.max(0, p - cost - f), inWindow });
    } else {
      weights.push({ e, weight: days, inWindow });
    }
  }

  if (input.kind === "fixed") {
    const contract = input.contractEur ?? 0;
    // Earned in proportion to the days worked against the days planned.
    price = mode === "projected" ? contract : plannedDays > 0 ? contract * Math.min(1, totalDays / plannedDays) : 0;
  }

  const margin = price - expertCost - fee;
  const pool = Math.max(0, margin);
  const split = SPLITS[input.kind];
  const lines: ResultLine[] = [];
  const shares: Record<string, number> = {};

  for (const key of shareKeysFor(input.kind)) {
    const amount = (pool * (split[key] ?? 0)) / 100;
    shares[key] = round2(amount);
    if (key !== "sourcing") {
      distribute(key, amount, setup.shares[key] ?? [], lines);
      continue;
    }
    const totalWeight = weights.reduce((s, w) => s + w.weight, 0);
    if (totalWeight <= 0) {
      distribute(key, amount, setup.shares.sourcing ?? [], lines);
      continue;
    }
    for (const w of weights) {
      const expertPart = (amount * w.weight) / totalWeight;
      const toPartner = expertPart * w.inWindow;
      const lapsed = expertPart - toPartner;
      distribute(key, toPartner, setup.sourcingByStaffing?.[w.e.staffingId] ?? setup.shares.sourcing ?? [], lines);
      if (lapsed !== 0) lines.push({ share: key, recipient: HTP42, amount: lapsed });
    }
  }

  return {
    days: round2(totalDays),
    price: round2(price),
    expertCost: round2(expertCost),
    fee: round2(fee),
    margin: round2(margin),
    pool: round2(pool),
    shares,
    lines: mergeLines(lines),
    entryFee: round2(entryFee),
  };
}

export function computeProject(input: ProjectInput, setup: ProjectSetup): ProjectResult {
  const warnings: string[] = [];
  if (input.experts.length === 0) warnings.push("Nobody is staffed on this project yet, so there is no expert cost.");
  if (input.kind === "tm") {
    const missing = input.experts.filter((e) => e.clientRateEur == null).length;
    if (missing) {
      warnings.push(
        `${missing} expert${missing === 1 ? " has" : "s have"} no client day rate yet and ${missing === 1 ? "is" : "are"} left out of the figures.`,
      );
    }
  } else if (!input.contractEur) {
    warnings.push("The project has no contract amount.");
  }
  const noRate = input.experts.filter((e) => !(e.expertRateEur > 0)).length;
  if (noRate) {
    warnings.push(
      `${noRate} expert${noRate === 1 ? " has" : "s have"} no day rate on the staffing: the cost counts as zero and the HTP42 fee as the €100 minimum.`,
    );
  }
  if (input.kind === "fixed") {
    const planned = input.experts.reduce((s, e) => s + Math.max(0, e.daysPlanned), 0);
    const worked = input.experts.reduce((s, e) => s + Math.max(0, e.daysWorked), 0);
    if (planned <= 0 && worked > 0) {
      warnings.push("Days are being worked but none are allocated, so the earned amount cannot be worked out yet.");
    } else if (planned > 0 && worked > planned) {
      warnings.push("More days have been worked than were planned: the extra days reduce the margin.");
    }
  }
  if (input.experts.some((e) => e.daysPlanned <= 0)) warnings.push("Some experts have no days allocated, so the projection is incomplete.");
  const projected = scenario(input, setup, "projected");
  const earned = scenario(input, setup, "earned");
  if (projected.margin < 0) warnings.push("The projected margin is negative: there is nothing to split.");
  if (projected.lines.some((l) => l.recipient === UNASSIGNED)) warnings.push("Some shares have nobody assigned.");
  return { projected, earned, warnings };
}

// ---------------------------------------------------------------------------
// Opportunities: splitting an expected margin before the project exists
// ---------------------------------------------------------------------------
// On an opportunity only three things are known: what the client would pay
// (value), the total margin expected on it, and roughly how many expert days it
// represents. The expert cost is what is left (value - margin), so the HTP42
// fee follows from the same rule as on a project, and the partners' margin is
// the rest.
export type OpportunityMargin = {
  htp42: number;
  partner: number;
  // False when no days were given, so the EUR 100 per day floor could not be applied.
  minimumApplied: boolean;
  usedMinimum: boolean; // the floor, not the 5%, set the fee
};

export function splitOpportunityMargin(
  value: number | null,
  margin: number | null,
  days: number | null,
): OpportunityMargin | null {
  if (margin == null || !(margin > 0)) return null;
  const expertCost = Math.max(0, (value ?? 0) - margin);
  const percent = expertCost * HTP42_FEE_RATE;
  const floor = days != null && days > 0 ? days * HTP42_FEE_MIN_PER_DAY_EUR : 0;
  // HTP42's part can never exceed the margin there is.
  const htp42 = Math.min(margin, Math.max(percent, floor));
  return {
    htp42: round2(htp42),
    partner: round2(margin - htp42),
    minimumApplied: floor > 0,
    usedMinimum: floor > percent,
  };
}

// How the partners' margin divides between the roles for a project type
// ("Time & Material" or "Fixed Price"; anything else returns null).
export function partnerMarginByRole(
  projectType: string,
  partnerMargin: number,
): { key: ShareKey; label: string; pct: number; amount: number }[] | null {
  const kind: ProjectKind | null =
    projectType === "Time & Material" ? "tm" : projectType === "Fixed Price" ? "fixed" : null;
  if (!kind) return null;
  return shareKeysFor(kind).map((key) => ({
    key,
    label: SHARE_LABELS[key],
    pct: SPLITS[kind][key] ?? 0,
    amount: round2((partnerMargin * (SPLITS[kind][key] ?? 0)) / 100),
  }));
}

// ---------------------------------------------------------------------------
// Referral agreements
// ---------------------------------------------------------------------------
export type ReferralShareKey = "sourcing" | "selling";
export const REFERRAL_SPLIT = { sourcing: 40, htp42: 20, selling: 40 } as const;
export const REFERRAL_LABELS: Record<ReferralShareKey, string> = {
  sourcing: "Sourcing & framing",
  selling: "Selling & door opening",
};
export const REFERRAL_HELP: Record<ReferralShareKey, string> = {
  sourcing: "The partner who finds the company and helps frame the referral agreement.",
  selling: "The partner who opens the door with the client and supports the sale.",
};

export type ReferralResult = {
  fee: number;
  htp42: number;
  lines: { share: ReferralShareKey; recipient: string; amount: number }[];
};

export function computeReferral(
  feeEur: number,
  shares: Partial<Record<ReferralShareKey, Allocation[]>>,
): ReferralResult {
  const fee = Math.max(0, feeEur || 0);
  const lines: ReferralResult["lines"] = [];
  for (const key of ["sourcing", "selling"] as ReferralShareKey[]) {
    const amount = (fee * REFERRAL_SPLIT[key]) / 100;
    const parts = normalizeAllocations(shares[key]);
    if (amount === 0) continue;
    if (parts.length === 0) lines.push({ share: key, recipient: UNASSIGNED, amount: round2(amount) });
    else for (const p of parts) lines.push({ share: key, recipient: p.memberId, amount: round2((amount * p.pct) / 100) });
  }
  return { fee: round2(fee), htp42: round2((fee * REFERRAL_SPLIT.htp42) / 100), lines };
}

// ---------------------------------------------------------------------------
// The 12-month sourcing window
// ---------------------------------------------------------------------------
// ISO date (yyyy-mm-dd) + n months, as an ISO date. The window ends on that day.
export function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, d));
  return date.toISOString().slice(0, 10);
}

// Part of [start, end] that falls before `cutoff` (all ISO dates, end inclusive).
export function fractionBefore(start: string | null, end: string | null, cutoff: string | null): number {
  if (!cutoff) return 1;
  if (!start) return 1;
  if (start >= cutoff) return 0;
  if (!end || end < start) return 1;
  if (end < cutoff) return 1;
  const day = 86_400_000;
  const total = (Date.parse(end) - Date.parse(start)) / day + 1;
  const before = (Date.parse(cutoff) - Date.parse(start)) / day;
  return total > 0 ? Math.min(1, Math.max(0, before / total)) : 1;
}
