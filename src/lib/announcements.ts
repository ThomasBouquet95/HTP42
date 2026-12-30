// Storage for network announcements: one small, lazily-created Airtable table.
// Server-only. The rules for what is on show live in announcement-rules.ts.

import { env } from "./env";
import type { Announcement } from "./announcement-rules";

const TABLE = "Announcements";
const F = {
  title: "Title",
  body: "Body",
  status: "Status", // Published | Hidden
  expiresOn: "Expires On", // yyyy-mm-dd or empty
  createdAt: "Created At",
  createdBy: "Created By",
  updatedAt: "Updated At",
} as const;

const apiRoot = () => (process.env.AIRTABLE_ENDPOINT_URL || "https://api.airtable.com").replace(/\/+$/, "");
const metaTablesUrl = () => `${apiRoot()}/v0/meta/bases/${env.airtableBaseId}/tables`;
const dataUrl = () => `${apiRoot()}/v0/${env.airtableBaseId}/${encodeURIComponent(TABLE)}`;
const authHeaders = () => ({ Authorization: `Bearer ${env.airtablePat}` });
const jsonHeaders = () => ({ ...authHeaders(), "Content-Type": "application/json" });

// Airtable answers 429 beyond five requests a second: wait and try again.
async function af(url: string | URL, init?: RequestInit): Promise<Response> {
  let res = await fetch(url, { ...init, cache: "no-store" });
  for (let attempt = 1; res.status === 429 && attempt <= 4; attempt++) {
    await new Promise((r) => setTimeout(r, 400 * attempt));
    res = await fetch(url, { ...init, cache: "no-store" });
  }
  return res;
}

async function isMissingTable(res: Response): Promise<boolean> {
  if (res.status === 404) return true;
  if (res.status !== 403 && res.status !== 422) return false;
  const text = await res.clone().text().catch(() => "");
  return /TABLE_NOT_FOUND|MODEL_NOT_FOUND|NOT_FOUND/.test(text);
}

let tableReady = false;
async function ensureTable(): Promise<void> {
  if (tableReady) return;
  const res = await af(metaTablesUrl(), { headers: authHeaders() });
  if (!res.ok) throw new Error(`Could not read the base structure (${res.status}).`);
  const data = (await res.json()) as { tables?: Array<{ name: string }> };
  if (!(data.tables ?? []).some((t) => t.name === TABLE)) {
    const create = await af(metaTablesUrl(), {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({
        name: TABLE,
        description: "Announcements from the HTP42 team, shown on every member's home page. Maintained by the HTP42 portal.",
        fields: [
          { name: F.title, type: "singleLineText" },
          { name: F.body, type: "multilineText" },
          { name: F.status, type: "singleLineText" },
          { name: F.expiresOn, type: "singleLineText" },
          { name: F.createdAt, type: "singleLineText" },
          { name: F.createdBy, type: "singleLineText" },
          { name: F.updatedAt, type: "singleLineText" },
        ],
      }),
    });
    if (!create.ok) throw new Error(`Could not create the Announcements table (${create.status}).`);
  }
  tableReady = true;
}

type Rec = { id: string; fields: Record<string, unknown> };
const s = (r: Rec, name: string) => (typeof r.fields[name] === "string" ? (r.fields[name] as string) : "");

function toAnnouncement(r: Rec): Announcement {
  return {
    id: r.id,
    title: s(r, F.title),
    body: s(r, F.body),
    published: s(r, F.status) !== "Hidden",
    expiresOn: s(r, F.expiresOn),
    createdAt: s(r, F.createdAt),
    createdBy: s(r, F.createdBy),
  };
}

// Every announcement, newest first. [] when none has ever been written (the
// table does not exist yet); any other failure throws.
export async function listAnnouncements(): Promise<Announcement[]> {
  const out: Rec[] = [];
  let offset: string | undefined;
  do {
    const url = new URL(dataUrl());
    if (offset) url.searchParams.set("offset", offset);
    const res = await af(url, { headers: authHeaders() });
    if (!res.ok) {
      if (!offset && (await isMissingTable(res))) return [];
      throw new Error(`Could not read the announcements (${res.status}).`);
    }
    const data = (await res.json()) as { records: Rec[]; offset?: string };
    out.push(...data.records);
    offset = data.offset;
  } while (offset);
  return out.map(toAnnouncement).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export type AnnouncementInput = { title: string; body: string; published: boolean; expiresOn: string };

const writeFields = (input: AnnouncementInput) => ({
  [F.title]: input.title,
  [F.body]: input.body,
  [F.status]: input.published ? "Published" : "Hidden",
  [F.expiresOn]: input.expiresOn,
  [F.updatedAt]: new Date().toISOString(),
});

export async function createAnnouncement(input: AnnouncementInput, by: string): Promise<Announcement> {
  await ensureTable();
  const res = await af(dataUrl(), {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({
      records: [{ fields: { ...writeFields(input), [F.createdAt]: new Date().toISOString(), [F.createdBy]: by } }],
    }),
  });
  if (!res.ok) throw new Error(`Could not save the announcement (${res.status}).`);
  const data = (await res.json()) as { records: Rec[] };
  return toAnnouncement(data.records[0]);
}

export async function updateAnnouncement(id: string, input: AnnouncementInput): Promise<Announcement> {
  const res = await af(dataUrl(), {
    method: "PATCH",
    headers: jsonHeaders(),
    body: JSON.stringify({ records: [{ id, fields: writeFields(input) }] }),
  });
  if (!res.ok) throw new Error(`Could not save the announcement (${res.status}).`);
  const data = (await res.json()) as { records: Rec[] };
  return toAnnouncement(data.records[0]);
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const res = await af(`${dataUrl()}/${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders() });
  if (!res.ok && res.status !== 404) throw new Error(`Could not delete the announcement (${res.status}).`);
}
