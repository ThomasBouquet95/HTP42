// Storage for the 2027 incentive model: who owns which client and department,
// how each project's shares are assigned, and the referral agreements. Amounts
// are never stored: they are always computed from the live projects, staffings
// and timesheets (see retribution-server.ts).
//
// Kept in one small, lazily-created Airtable table of JSON documents, so none
// of the operational tables (Projects, Clients, Project Staffing) change shape.

import { env } from "./env";
import type { Allocation, ProjectSetup, ReferralShareKey } from "./retribution-model";

export type Department = { id: string; name: string; ownerId: string };
// A client's account structure: the overall owner and its departments.
export type ClientStructure = { ownerId: string; departments: Department[] };

export type Referral = {
  id: string;
  // The company HTP42 has a referral agreement with (e.g. a software vendor).
  company: string;
  // The client the company sold to.
  client: string;
  description: string;
  date: string; // yyyy-mm-dd, signature or sale date
  contractValueEur: number;
  feePct: number; // percent of the contract value
  receivedEur: number; // fee collected so far
  shares: Partial<Record<ReferralShareKey, Allocation[]>>;
};

const TABLE = "Retribution Setup";
const F = {
  key: "Key", // client:<recId> | project:<recId> | referral:<id>
  kind: "Kind",
  data: "Data",
  updatedAt: "Updated At",
  updatedBy: "Updated By",
} as const;

// The Airtable SDK honours AIRTABLE_ENDPOINT_URL; do the same here so a local
// stand-in can serve this table too.
const apiRoot = () => (process.env.AIRTABLE_ENDPOINT_URL || "https://api.airtable.com").replace(/\/+$/, "");
const metaTablesUrl = () => `${apiRoot()}/v0/meta/bases/${env.airtableBaseId}/tables`;
const dataUrl = () => `${apiRoot()}/v0/${env.airtableBaseId}/${encodeURIComponent(TABLE)}`;
const authHeaders = () => ({ Authorization: `Bearer ${env.airtablePat}` });
const jsonHeaders = () => ({ ...authHeaders(), "Content-Type": "application/json" });

let tableReady = false;
async function ensureTable(): Promise<boolean> {
  if (tableReady) return true;
  try {
    const res = await fetch(metaTablesUrl(), { headers: authHeaders(), cache: "no-store" });
    if (!res.ok) return false;
    const data = (await res.json()) as { tables?: Array<{ name: string }> };
    if ((data.tables ?? []).some((t) => t.name === TABLE)) {
      tableReady = true;
      return true;
    }
    const create = await fetch(metaTablesUrl(), {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({
        name: TABLE,
        description:
          "2027 incentive model: client owners and departments, each project's share assignments, and referral agreements (JSON, maintained by the HTP42 portal). Amounts are computed live, not stored.",
        fields: [
          { name: F.key, type: "singleLineText" },
          { name: F.kind, type: "singleLineText" },
          { name: F.data, type: "multilineText" },
          { name: F.updatedAt, type: "singleLineText" },
          { name: F.updatedBy, type: "singleLineText" },
        ],
      }),
    });
    if (create.ok) tableReady = true;
    else console.error("ensure Retribution Setup table failed:", create.status, await create.text().catch(() => ""));
    return tableReady;
  } catch (e) {
    console.error("ensure Retribution Setup table error:", e);
    return false;
  }
}

type Rec = { id: string; fields: Record<string, unknown> };

async function fetchAll(): Promise<Rec[]> {
  const out: Rec[] = [];
  let offset: string | undefined;
  do {
    const url = new URL(dataUrl());
    if (offset) url.searchParams.set("offset", offset);
    const res = await fetch(url, { headers: authHeaders(), cache: "no-store" });
    if (!res.ok) throw new Error(`Could not read the retribution setup (${res.status}).`);
    const data = (await res.json()) as { records: Rec[]; offset?: string };
    out.push(...data.records);
    offset = data.offset;
  } while (offset);
  return out;
}

export type RetributionStore = {
  clients: Map<string, ClientStructure>; // by client record id
  projects: Map<string, ProjectSetup>; // by project record id
  referrals: Referral[];
};

const asAllocations = (v: unknown): Allocation[] =>
  Array.isArray(v)
    ? v
        .map((a) => ({ memberId: String((a as Allocation)?.memberId ?? ""), pct: Number((a as Allocation)?.pct) || 0 }))
        .filter((a) => a.memberId)
    : [];

function asShares<K extends string>(v: unknown): Partial<Record<K, Allocation[]>> {
  const out: Partial<Record<K, Allocation[]>> = {};
  if (v && typeof v === "object") {
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) out[k as K] = asAllocations(val);
  }
  return out;
}

export async function loadRetributionStore(): Promise<RetributionStore> {
  const store: RetributionStore = { clients: new Map(), projects: new Map(), referrals: [] };
  if (!(await ensureTable())) return store;
  for (const r of await fetchAll()) {
    const key = String(r.fields[F.key] ?? "");
    const sep = key.indexOf(":");
    if (sep < 0) continue;
    const kind = key.slice(0, sep);
    const id = key.slice(sep + 1);
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(String(r.fields[F.data] ?? "{}")) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (kind === "client") {
      store.clients.set(id, {
        ownerId: String(data.ownerId ?? ""),
        departments: Array.isArray(data.departments)
          ? (data.departments as Department[])
              .map((d) => ({ id: String(d?.id ?? ""), name: String(d?.name ?? ""), ownerId: String(d?.ownerId ?? "") }))
              .filter((d) => d.id && d.name)
          : [],
      });
    } else if (kind === "project") {
      const rates: Record<string, number> = {};
      for (const [k, v] of Object.entries((data.clientRates as Record<string, unknown>) ?? {})) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) rates[k] = n;
      }
      const bySt: Record<string, Allocation[]> = {};
      for (const [k, v] of Object.entries((data.sourcingByStaffing as Record<string, unknown>) ?? {})) {
        const a = asAllocations(v);
        if (a.length) bySt[k] = a;
      }
      store.projects.set(id, {
        departmentId: String(data.departmentId ?? "") || undefined,
        shares: asShares(data.shares),
        sourcingByStaffing: bySt,
        clientRates: rates,
      });
    } else if (kind === "referral") {
      store.referrals.push({
        id,
        company: String(data.company ?? ""),
        client: String(data.client ?? ""),
        description: String(data.description ?? ""),
        date: String(data.date ?? ""),
        contractValueEur: Number(data.contractValueEur) || 0,
        feePct: Number(data.feePct) || 0,
        receivedEur: Number(data.receivedEur) || 0,
        shares: asShares(data.shares),
      });
    }
  }
  store.referrals.sort((a, b) => (b.date || "").localeCompare(a.date || "") || a.company.localeCompare(b.company));
  return store;
}

async function findRecordId(key: string): Promise<string | null> {
  const url = new URL(dataUrl());
  url.searchParams.set("filterByFormula", `{${F.key}} = '${key.replace(/'/g, "")}'`);
  url.searchParams.set("maxRecords", "1");
  const res = await fetch(url, { headers: authHeaders(), cache: "no-store" });
  if (!res.ok) return null;
  const data = (await res.json()) as { records: { id: string }[] };
  return data.records[0]?.id ?? null;
}

async function upsert(key: string, data: unknown, by: string): Promise<void> {
  if (!(await ensureTable())) throw new Error("Could not prepare the retribution setup table.");
  const id = await findRecordId(key);
  const body = JSON.stringify({
    fields: {
      [F.key]: key,
      [F.kind]: key.slice(0, key.indexOf(":")),
      [F.data]: JSON.stringify(data),
      [F.updatedAt]: new Date().toISOString(),
      [F.updatedBy]: by,
    },
  });
  const res = id
    ? await fetch(`${dataUrl()}/${id}`, { method: "PATCH", headers: jsonHeaders(), body })
    : await fetch(dataUrl(), { method: "POST", headers: jsonHeaders(), body });
  if (!res.ok) throw new Error(`Could not save (${res.status}). ${await res.text().catch(() => "")}`);
}

async function remove(key: string): Promise<void> {
  if (!(await ensureTable())) return;
  const id = await findRecordId(key);
  if (!id) return;
  const res = await fetch(`${dataUrl()}/${id}`, { method: "DELETE", headers: authHeaders() });
  if (!res.ok) throw new Error(`Could not delete (${res.status}).`);
}

export const saveClientStructure = (clientId: string, s: ClientStructure, by: string) => upsert(`client:${clientId}`, s, by);
export const saveProjectSetup = (projectId: string, s: ProjectSetup, by: string) => upsert(`project:${projectId}`, s, by);
export const saveReferral = (r: Referral, by: string) => upsert(`referral:${r.id}`, r, by);
export const deleteReferral = (id: string) => remove(`referral:${id}`);
export const deleteProjectSetup = (projectId: string) => remove(`project:${projectId}`);
