// Network KPIs for the admin Members area: how many network members are on
// client missions, by tier and by month, and what the time & material staffings
// earn HTP42 per working day. Pure functions over data the page already loads.

export const TIERS = ["Platinum", "Gold", "Silver", "Bronze", "Guest"] as const;
export type Tier = (typeof TIERS)[number];

export type KpiMember = {
  id: string;
  name: string;
  status: string;
  tier: string;
  currency: string;
  htp42DailyRate: number | null; // what HTP42 bills the client for this member
};
export type KpiStaffing = {
  id: string;
  memberId: string;
  projectCode: string;
  ratePerDay: number | null; // what the member invoices HTP42
  currency: string;
  fxToEur: number | null;
  daysAllocated: number | null;
  startDate: string | null;
  endDate: string | null;
};
export type KpiProject = {
  id: string;
  code: string;
  name: string;
  type: string; // "Time & Material" | "Fixed Price" | ""
  currency: string;
  fxToEur: number | null;
  totalAmount: number | null;
};
export type KpiPayment = {
  direction: string;
  type: string;
  status: string;
  projectId: string;
  invoiceDate: string | null;
  value: number | null;
  currency: string;
  fxToEur: number | null;
  valueEur: number | null;
};

export type RateSource = "Client rate (retribution set-up)" | "Member rate" | "Estimated (project total ÷ days)";

export type DailyRow = {
  staffingId: string;
  memberId: string;
  memberName: string;
  tier: string;
  projectCode: string;
  projectName: string;
  costPerDay: number; // EUR
  billedPerDay: number | null; // EUR, null when no billed rate can be worked out
  marginPerDay: number | null;
  source: RateSource | null;
};

export type MonthPoint = {
  month: string; // yyyy-mm
  label: string; // Jan
  total: number;
  byTier: Record<Tier, number>;
  future: boolean; // after the current month: based on planned staffing dates
};

export type NetworkKpis = {
  year: number;
  monthLabel: string; // "December 2026"
  activeThisMonth: number;
  networkSize: number; // active + partially active members
  bench: number;
  tierNow: Record<Tier, number>;
  months: MonthPoint[];
  daily: {
    rows: DailyRow[];
    marginPerDay: number;
    staffings: number;
    members: number;
    estimated: number;
    unpriced: number;
  };
  money: { tmMargin: number; overall: number; revenue: number; inflows: number; outflows: number };
};

const isInternal = (code: string) => code.trim().toUpperCase().startsWith("INT");
const codeKey = (c: string) => c.trim().toUpperCase();
const asTier = (t: string): Tier => ((TIERS as readonly string[]).includes(t) ? (t as Tier) : "Guest");
const emptyTiers = (): Record<Tier, number> => ({ Platinum: 0, Gold: 0, Silver: 0, Bronze: 0, Guest: 0 });
const toEur = (amount: number, currency: string, fx: number | null) =>
  !currency || currency === "EUR" ? amount : amount * (fx && fx > 0 ? fx : 1);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Is the staffing running at any point between two dates (inclusive)?
const overlaps = (s: KpiStaffing, from: string, to: string) =>
  !!s.startDate && s.startDate <= to && (s.endDate ?? "9999-12-31") >= from;

export function buildNetworkKpis(input: {
  today: string; // yyyy-mm-dd
  members: KpiMember[];
  staffings: KpiStaffing[];
  projects: KpiProject[];
  payments: KpiPayment[];
  // Client day rate per staffing id, in the project's currency (from the
  // retribution set-up), when one has been entered.
  clientRates: Record<string, number>;
}): NetworkKpis {
  const { today, members, staffings, projects, payments, clientRates } = input;
  const year = Number(today.slice(0, 4));
  const thisMonth = today.slice(0, 7);
  const memberById = new Map(members.map((m) => [m.id, m]));
  const projectByCode = new Map(projects.map((p) => [codeKey(p.code), p]));
  const projectById = new Map(projects.map((p) => [p.id, p]));

  // Client missions only: internal (INT-...) projects are not network activity.
  const client = staffings.filter((s) => s.memberId && s.projectCode && !isInternal(s.projectCode));

  const activeIn = (from: string, to: string) => {
    const ids = new Set<string>();
    for (const s of client) if (overlaps(s, from, to)) ids.add(s.memberId);
    return ids;
  };

  const months: MonthPoint[] = MONTHS.map((label, i) => {
    const month = `${year}-${String(i + 1).padStart(2, "0")}`;
    const lastDay = new Date(Date.UTC(year, i + 1, 0)).getUTCDate();
    const ids = activeIn(`${month}-01`, `${month}-${String(lastDay).padStart(2, "0")}`);
    const byTier = emptyTiers();
    for (const id of ids) byTier[asTier(memberById.get(id)?.tier ?? "")] += 1;
    return { month, label, total: ids.size, byTier, future: month > thisMonth };
  });
  const current = months.find((m) => m.month === thisMonth);

  const network = members.filter((m) => m.status === "Active" || m.status === "Partially Active");
  const activeThisMonth = current?.total ?? 0;

  // ---- What the time & material staffings earn per working day, today ----
  const daysByProject = new Map<string, number>();
  for (const s of client) {
    const k = codeKey(s.projectCode);
    daysByProject.set(k, (daysByProject.get(k) ?? 0) + Math.max(0, s.daysAllocated ?? 0));
  }
  const rows: DailyRow[] = [];
  for (const s of client) {
    if (!overlaps(s, today, today)) continue;
    const project = projectByCode.get(codeKey(s.projectCode));
    if (!project || project.type !== "Time & Material") continue;
    const member = memberById.get(s.memberId);
    const costPerDay = toEur(s.ratePerDay ?? 0, s.currency, s.fxToEur);

    let billedPerDay: number | null = null;
    let source: RateSource | null = null;
    const clientRate = clientRates[s.id];
    const plannedDays = daysByProject.get(codeKey(s.projectCode)) ?? 0;
    if (clientRate != null && clientRate > 0) {
      billedPerDay = toEur(clientRate, project.currency, project.fxToEur);
      source = "Client rate (retribution set-up)";
    } else if (member?.htp42DailyRate != null && member.htp42DailyRate > 0) {
      // The member's rate is in the member's currency: use the staffing's rate
      // when the currencies match, else the project's.
      const fx = member.currency === s.currency ? s.fxToEur : member.currency === project.currency ? project.fxToEur : null;
      billedPerDay = toEur(member.htp42DailyRate, member.currency, fx);
      source = "Member rate";
    } else if (project.totalAmount != null && project.totalAmount > 0 && plannedDays > 0) {
      billedPerDay = toEur(project.totalAmount, project.currency, project.fxToEur) / plannedDays;
      source = "Estimated (project total ÷ days)";
    }
    rows.push({
      staffingId: s.id,
      memberId: s.memberId,
      memberName: member?.name ?? "—",
      tier: asTier(member?.tier ?? ""),
      projectCode: project.code,
      projectName: project.name,
      costPerDay,
      billedPerDay,
      marginPerDay: billedPerDay == null ? null : billedPerDay - costPerDay,
      source,
    });
  }
  rows.sort((a, b) => (b.marginPerDay ?? -Infinity) - (a.marginPerDay ?? -Infinity) || a.memberName.localeCompare(b.memberName));

  // ---- Money, year to date, by invoice date ----
  let inflows = 0;
  let outflows = 0;
  let tmIn = 0;
  let tmOut = 0;
  for (const p of payments) {
    if (!p.invoiceDate || p.invoiceDate.slice(0, 4) !== String(year) || p.invoiceDate > today) continue;
    if (p.status === "Rejected" || p.status === "Canceled") continue;
    const eur = p.valueEur ?? (p.value != null ? toEur(p.value, p.currency, p.fxToEur) : 0);
    const tm = projectById.get(p.projectId)?.type === "Time & Material";
    if (p.direction === "Inflow") {
      inflows += eur;
      if (tm) tmIn += eur;
    } else if (p.direction === "Outflow") {
      outflows += eur;
      if (tm && p.type === "Subcontractor") tmOut += eur;
    }
  }

  const d = new Date(`${today}T12:00:00Z`);
  return {
    year,
    monthLabel: new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(d),
    activeThisMonth,
    networkSize: network.length,
    bench: Math.max(0, network.length - network.filter((m) => client.some((s) => s.memberId === m.id && overlaps(s, `${thisMonth}-01`, `${thisMonth}-31`))).length),
    tierNow: current?.byTier ?? emptyTiers(),
    months,
    daily: {
      rows,
      marginPerDay: rows.reduce((sum, r) => sum + (r.marginPerDay ?? 0), 0),
      staffings: rows.length,
      members: new Set(rows.map((r) => r.memberId)).size,
      estimated: rows.filter((r) => r.source === "Estimated (project total ÷ days)").length,
      unpriced: rows.filter((r) => r.billedPerDay == null).length,
    },
    money: { tmMargin: tmIn - tmOut, overall: inflows - outflows, revenue: inflows, inflows, outflows },
  };
}
