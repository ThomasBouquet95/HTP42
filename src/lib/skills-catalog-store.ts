// Storage for the team's changes to the skills catalog: one small,
// lazily-created Airtable table. The catalog the portal uses is the delivered
// one (skills-catalog-seed.json) with these rows on top, so the table only
// holds skills that were added, edited or retired. Server-only.

import { cache } from "react";
import { env } from "./env";
import { isSkillId, mergeCatalog, seedCatalog, domainName, domainOf, type CatalogSkill } from "./skills-framework";

const TABLE = "Skill Catalog";
const F = {
  id: "Skill ID",
  domain: "Domain",
  category: "Category",
  name: "Skill",
  type: "Skill Type",
  description: "Description",
  status: "Status", // Active | Retired
  updatedAt: "Updated At",
  updatedBy: "Updated By",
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
        description:
          "Changes to the HTP42 skills catalog made in the portal: skills added, edited or retired. Skills not listed here are as delivered with the framework. Maintained by the HTP42 portal.",
        fields: [
          { name: F.id, type: "singleLineText" },
          { name: F.domain, type: "singleLineText" },
          { name: F.category, type: "singleLineText" },
          { name: F.name, type: "singleLineText" },
          { name: F.type, type: "singleLineText" },
          { name: F.description, type: "multilineText" },
          { name: F.status, type: "singleLineText" },
          { name: F.updatedAt, type: "singleLineText" },
          { name: F.updatedBy, type: "singleLineText" },
        ],
      }),
    });
    if (!create.ok) throw new Error(`Could not create the Skill Catalog table (${create.status}).`);
  }
  tableReady = true;
}

type Rec = { id: string; fields: Record<string, unknown> };
const s = (r: Rec, name: string) => (typeof r.fields[name] === "string" ? (r.fields[name] as string).trim() : "");

async function listChanges(): Promise<{ recordId: string; skill: CatalogSkill }[]> {
  const out: Rec[] = [];
  let offset: string | undefined;
  do {
    const url = new URL(dataUrl());
    if (offset) url.searchParams.set("offset", offset);
    const res = await af(url, { headers: authHeaders() });
    if (!res.ok) {
      if (!offset && (await isMissingTable(res))) return [];
      throw new Error(`Could not read the skills catalog (${res.status}).`);
    }
    const data = (await res.json()) as { records: Rec[]; offset?: string };
    out.push(...data.records);
    offset = data.offset;
  } while (offset);
  return out
    .filter((r) => isSkillId(s(r, F.id)) && s(r, F.name))
    .map((r) => ({
      recordId: r.id,
      skill: {
        id: s(r, F.id),
        domain: domainOf(s(r, F.id)),
        category: s(r, F.category),
        name: s(r, F.name),
        type: s(r, F.type),
        description: s(r, F.description),
        status: s(r, F.status) === "Retired" ? "Retired" : "Active",
      },
    }));
}

// The catalog in use: as delivered, with the team's changes on top.
export const listSkillCatalog = cache(async function listSkillCatalog(): Promise<CatalogSkill[]> {
  const changes = await listChanges();
  return mergeCatalog(seedCatalog(), changes.map((c) => c.skill));
});

// For pages that only show or search skills: if the team's changes cannot be
// read, carry on with the delivered catalog rather than fail the whole page.
export async function listSkillCatalogSafe(): Promise<CatalogSkill[]> {
  try {
    return await listSkillCatalog();
  } catch (e) {
    console.error("[skills] catalog changes unavailable, using the delivered catalog", e);
    return seedCatalog();
  }
}

// Add a skill or change an existing one (same id). Returns the saved skill.
export async function saveCatalogSkill(skill: CatalogSkill, by: string): Promise<CatalogSkill> {
  await ensureTable();
  const existing = (await listChanges()).find((c) => c.skill.id === skill.id);
  const fields = {
    [F.id]: skill.id,
    [F.domain]: domainName(skill.domain),
    [F.category]: skill.category,
    [F.name]: skill.name,
    [F.type]: skill.type,
    [F.description]: skill.description,
    [F.status]: skill.status,
    [F.updatedAt]: new Date().toISOString(),
    [F.updatedBy]: by,
  };
  const res = await af(dataUrl(), {
    method: existing ? "PATCH" : "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ records: [existing ? { id: existing.recordId, fields } : { fields }] }),
  });
  if (!res.ok) throw new Error(`Could not save the skill (${res.status}).`);
  return skill;
}
