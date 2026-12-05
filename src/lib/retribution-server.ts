// Assembles the 2027 incentive model from live data: projects, staffings,
// approved timesheets, members and clients, plus the share assignments kept in
// the retribution store. Server-only.

import {
  listAllMembers,
  listAllStaffings,
  listAllTimesheets,
  listClients,
  listProjects,
  type TimesheetStatus,
} from "./airtable";
import {
  addMonthsIso,
  computeProject,
  computeReferral,
  fractionBefore,
  SOURCING_MONTHS,
  toExpertInputs,
  type ProjectKind,
  type ProjectResult,
  type ProjectSetup,
  type ReferralResult,
  type ShareKey,
} from "./retribution-model";
import { loadRetributionStore, type ClientStructure, type Referral } from "./retribution-store";

// "Earned as days are worked": days on approved timesheets (Invoiced / Paid are
// legacy statuses that sit after Approved).
const EARNED_STATUSES: TimesheetStatus[] = ["Approved", "Invoiced", "Paid"];
const HOURS_PER_DAY = 8;
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"] as const;

export type PersonOpt = { id: string; code: string; name: string; role: string };

export type ExpertRow = {
  staffingId: string;
  memberId: string;
  memberName: string;
  role: string;
  expertRate: number | null; // in the staffing's currency
  expertCurrency: string;
  expertRateEur: number;
  clientRate: number | null; // in the project's currency
  suggestedClientRate: number | null; // the member's HTP42 rate, as a starting point
  daysPlanned: number;
  daysWorked: number;
  startDate: string | null;
  endDate: string | null;
  // Last day of the 12-month sourcing window for this expert (null if unknown).
  sourcingUntil: string | null;
  firstEngagement: boolean;
  // Inputs of the 12-month rule, so the browser can recompute as shares change.
  plannedSourcingFraction: number;
  workedDaysInSourcingWindow: number;
};

export type ProjectView = {
  id: string;
  code: string;
  name: string;
  type: string;
  kind: ProjectKind | null;
  status: string;
  startDate: string | null;
  clientId: string;
  clientName: string;
  currency: string;
  fxToEur: number; // project currency -> EUR
  contract: number | null;
  contractEur: number | null;
  configured: boolean;
  setup: ProjectSetup;
  departmentName: string;
  // The department owner, else the client owner: the default relationship owner.
  defaultRelationshipOwnerId: string;
  experts: ExpertRow[];
  result: ProjectResult | null;
  // Rates or contract in a currency with no FX rate on record.
  fxWarnings: string[];
};

export type ReferralView = Referral & { feeEur: number; projected: ReferralResult; earned: ReferralResult };

export type ClientView = {
  id: string;
  code: string;
  name: string;
  kind: string;
  structure: ClientStructure;
  projects: { id: string; code: string; name: string; status: string; departmentId: string }[];
};

export type RetributionData = {
  projects: ProjectView[];
  referrals: ReferralView[];
  clients: ClientView[];
  people: PersonOpt[];
};

const codeKey = (code: string) => code.trim().toUpperCase();

const addDays = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function loadRetributionData(): Promise<RetributionData> {
  const [projects, staffings, timesheets, members, clients, store] = await Promise.all([
    listProjects(),
    listAllStaffings(),
    listAllTimesheets(),
    listAllMembers(),
    listClients(),
    loadRetributionStore(),
  ]);

  const memberById = new Map(members.map((m) => [m.id, m]));
  const clientById = new Map(clients.map((c) => [c.id, c]));
  // Staffings point at a project by its code; match loosely (case, spaces) as
  // the rest of the portal does.
  const projectByCode = new Map(projects.map((p) => [codeKey(p.projectCode), p]));

  // Each expert's first engagement with HTP42, across every project.
  const firstStart = new Map<string, { date: string; staffingId: string }>();
  for (const s of staffings) {
    if (!s.startDate) continue;
    for (const memberId of s.memberRecordIds) {
      const cur = firstStart.get(memberId);
      if (!cur || s.startDate < cur.date) firstStart.set(memberId, { date: s.startDate, staffingId: s.id });
    }
  }

  // Approved days per staffing, with the date of each day.
  const worked = new Map<string, { date: string; days: number }[]>();
  for (const t of timesheets) {
    if (!EARNED_STATUSES.includes(t.status) || !t.staffingRecordId || !t.startDate) continue;
    const list = worked.get(t.staffingRecordId) ?? [];
    DAYS.forEach((d, i) => {
      const hours = t[d]?.hours ?? 0;
      if (hours > 0) list.push({ date: addDays(t.startDate!, i), days: hours / HOURS_PER_DAY });
    });
    worked.set(t.staffingRecordId, list);
  }

  const staffingsByProject = new Map<string, typeof staffings>();
  for (const s of staffings) {
    const p = projectByCode.get(codeKey(s.projectCode));
    if (!p) continue;
    const list = staffingsByProject.get(p.id) ?? [];
    list.push(s);
    staffingsByProject.set(p.id, list);
  }

  const projectViews: ProjectView[] = projects.map((p) => {
    const kind: ProjectKind | null = p.type === "Time & Material" ? "tm" : p.type === "Fixed Price" ? "fixed" : null;
    const setup: ProjectSetup = store.projects.get(p.id) ?? { shares: {} };
    const fxWarnings: string[] = [];
    const projectFx = p.currency === "EUR" || !p.currency ? 1 : p.fxToEur ?? 0;
    if (!projectFx) fxWarnings.push(`No FX rate to EUR on the project (${p.currency}); amounts are shown 1:1.`);
    const fx = projectFx || 1;
    const clientId = p.clientRecordIds[0] ?? "";
    const client = clientById.get(clientId);
    const structure = store.clients.get(clientId) ?? { ownerId: "", departments: [] };
    const department = structure.departments.find((d) => d.id === setup.departmentId);

    const experts: ExpertRow[] = (staffingsByProject.get(p.id) ?? []).map((s) => {
      const memberId = s.memberRecordIds[0] ?? "";
      const member = memberById.get(memberId);
      const sFx = s.currency === "EUR" || !s.currency ? 1 : s.fxToEur ?? 0;
      if (!sFx) fxWarnings.push(`No FX rate to EUR on staffing ${s.staffingCode} (${s.currency}); shown 1:1.`);
      const first = firstStart.get(memberId);
      const sourcingUntil = first ? addMonthsIso(first.date, SOURCING_MONTHS) : null;
      const days = worked.get(s.id) ?? [];
      const clientRate = setup.clientRates?.[s.id] ?? null;
      return {
        staffingId: s.id,
        memberId,
        memberName: member?.fullName || s.memberCodes[0] || "—",
        role: s.roleInProject,
        expertRate: s.ratePerDay,
        expertCurrency: s.currency || "EUR",
        expertRateEur: (s.ratePerDay ?? 0) * (sFx || 1),
        clientRate,
        suggestedClientRate: member?.htp42DailyRate ?? null,
        daysPlanned: s.daysAllocated ?? 0,
        daysWorked: days.reduce((sum, d) => sum + d.days, 0),
        startDate: s.startDate,
        endDate: s.endDate,
        sourcingUntil,
        firstEngagement: first?.staffingId === s.id,
        plannedSourcingFraction: fractionBefore(s.startDate, s.endDate, sourcingUntil),
        workedDaysInSourcingWindow: days
          .filter((d) => !sourcingUntil || d.date < sourcingUntil)
          .reduce((sum, d) => sum + d.days, 0),
      };
    });

    const contractEur = p.totalAmount != null ? p.totalAmount * fx : null;
    const result = kind ? computeProject({ kind, contractEur, experts: toExpertInputs(experts, fx) }, setup) : null;

    return {
      id: p.id,
      code: p.projectCode,
      name: p.projectName,
      type: p.type,
      kind,
      status: p.status,
      startDate: p.startDate,
      clientId,
      clientName: client?.clientName || p.clientCodes[0] || "",
      currency: p.currency || "EUR",
      fxToEur: fx,
      contract: p.totalAmount,
      contractEur,
      configured: Object.values(setup.shares).some((a) => (a ?? []).length > 0),
      setup,
      departmentName: department?.name ?? "",
      defaultRelationshipOwnerId: department?.ownerId || structure.ownerId || "",
      experts,
      result,
      fxWarnings: [...new Set(fxWarnings)],
    };
  });

  const referrals: ReferralView[] = store.referrals.map((r) => {
    const feeEur = (r.contractValueEur * r.feePct) / 100;
    return {
      ...r,
      feeEur,
      projected: computeReferral(feeEur, r.shares),
      earned: computeReferral(Math.min(r.receivedEur, feeEur || r.receivedEur), r.shares),
    };
  });

  const clientViews = buildClientViews(clients, projects, store);
  const people = buildPeople(members, store);

  return { projects: projectViews, referrals, clients: clientViews, people };
}

type StoreT = Awaited<ReturnType<typeof loadRetributionStore>>;

function buildClientViews(
  clients: Awaited<ReturnType<typeof listClients>>,
  projects: Awaited<ReturnType<typeof listProjects>>,
  store: StoreT,
): ClientView[] {
  return clients.map((c) => ({
    id: c.id,
    code: c.clientCode,
    name: c.clientName,
    kind: c.kind,
    structure: store.clients.get(c.id) ?? { ownerId: "", departments: [] },
    projects: projects
      .filter((p) => p.clientRecordIds.includes(c.id))
      .map((p) => ({
        id: p.id,
        code: p.projectCode,
        name: p.projectName,
        status: p.status,
        departmentId: store.projects.get(p.id)?.departmentId ?? "",
      })),
  }));
}

// Who can be chosen: active members, partners and admins first. Anyone already
// named in a saved set-up stays in the list even if they have since become
// inactive, so their name still shows and their share is not silently dropped.
function buildPeople(members: Awaited<ReturnType<typeof listAllMembers>>, store: StoreT): PersonOpt[] {
  const referenced = new Set<string>();
  const addAll = (shares: Partial<Record<string, { memberId: string }[]>>) => {
    for (const list of Object.values(shares)) for (const a of list ?? []) referenced.add(a.memberId);
  };
  for (const c of store.clients.values()) {
    if (c.ownerId) referenced.add(c.ownerId);
    for (const d of c.departments) if (d.ownerId) referenced.add(d.ownerId);
  }
  for (const p of store.projects.values()) {
    addAll(p.shares);
    addAll(p.sourcingByStaffing ?? {});
  }
  for (const r of store.referrals) addAll(r.shares);

  const rank = (role: string) => (role === "Partner" ? 0 : role === "Admin" ? 1 : 2);
  return members
    .filter((m) => m.status === "Active" || m.status === "Partially Active" || referenced.has(m.id))
    .map((m) => {
      const active = m.status === "Active" || m.status === "Partially Active";
      return {
        id: m.id,
        code: m.memberCode,
        name: `${m.fullName || m.memberCode}${active ? "" : " (inactive)"}`,
        role: m.role || "Member",
      };
    })
    .sort((a, b) => rank(a.role) - rank(b.role) || a.name.localeCompare(b.name));
}

// Ownership and departments only (for the Clients page): no staffings or
// timesheets are read, so it stays light.
export async function loadAccountData(): Promise<{ clients: ClientView[]; people: PersonOpt[] }> {
  const [projects, members, clients, store] = await Promise.all([
    listProjects(),
    listAllMembers(),
    listClients(),
    loadRetributionStore(),
  ]);
  return { clients: buildClientViews(clients, projects, store), people: buildPeople(members, store) };
}

// What one person receives, per project and per referral. Carries only that
// person's own amounts, so it is safe to send to their browser.
export type PersonalLine = {
  kind: "project" | "referral";
  id: string;
  code: string;
  name: string;
  client: string;
  type: string;
  status: string;
  roles: { share: string; projected: number; earned: number }[];
  projected: number;
  earned: number;
};

export function personalRetribution(data: RetributionData, memberId: string): PersonalLine[] {
  const out: PersonalLine[] = [];
  const collect = (
    projected: { share: string; recipient: string; amount: number }[],
    earned: { share: string; recipient: string; amount: number }[],
  ) => {
    const roles = new Map<string, { share: string; projected: number; earned: number }>();
    for (const l of projected) {
      if (l.recipient !== memberId) continue;
      const r = roles.get(l.share) ?? { share: l.share, projected: 0, earned: 0 };
      r.projected += l.amount;
      roles.set(l.share, r);
    }
    for (const l of earned) {
      if (l.recipient !== memberId) continue;
      const r = roles.get(l.share) ?? { share: l.share, projected: 0, earned: 0 };
      r.earned += l.amount;
      roles.set(l.share, r);
    }
    return [...roles.values()];
  };
  for (const p of data.projects) {
    if (!p.configured || !p.result) continue;
    const roles = collect(p.result.projected.lines, p.result.earned.lines);
    if (roles.length === 0) continue;
    out.push({
      kind: "project",
      id: p.id,
      code: p.code,
      name: p.name,
      client: p.clientName,
      type: p.type,
      status: p.status,
      roles,
      projected: roles.reduce((s, r) => s + r.projected, 0),
      earned: roles.reduce((s, r) => s + r.earned, 0),
    });
  }
  for (const r of data.referrals) {
    const roles = collect(r.projected.lines, r.earned.lines);
    if (roles.length === 0) continue;
    out.push({
      kind: "referral",
      id: r.id,
      code: "Referral",
      name: r.company,
      client: r.client,
      type: "Referral",
      status: r.receivedEur >= r.feeEur && r.feeEur > 0 ? "Received" : r.receivedEur > 0 ? "Partly received" : "Expected",
      roles,
      projected: roles.reduce((s, x) => s + x.projected, 0),
      earned: roles.reduce((s, x) => s + x.earned, 0),
    });
  }
  return out.sort((a, b) => b.projected - a.projected);
}

export type { ShareKey };
