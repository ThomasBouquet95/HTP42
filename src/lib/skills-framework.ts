// The HTP42 Network Skills Framework: one shared catalog (Domain > Category >
// Skill, stable IDs such as PRG-04-02) and a 1-5 proficiency scale on which
// every member rates themselves. Pure and client-safe: no Airtable here.

import seed from "./skills-catalog-seed.json";
import roleSeed from "./skills-roles-seed.json";
import type { SearchField } from "./member-search";

export const SKILL_DOMAINS = [
  { code: "CDM", name: "Clinical Data Management" },
  { code: "PRG", name: "Statistical & Clinical Programming" },
  { code: "BST", name: "Biostatistics & Quantitative Sciences" },
  { code: "STD", name: "Clinical Data Standards & Digital Data Flow" },
  { code: "DEV", name: "Drug Development, Regulatory & GxP Knowledge" },
  { code: "DAT", name: "Data Engineering, Platforms & Governance" },
  { code: "AIM", name: "AI, Machine Learning & Advanced Analytics" },
  { code: "CLD", name: "Cloud, Infrastructure & Software Engineering" },
  { code: "ARC", name: "Architecture" },
  { code: "STR", name: "Strategy & Consulting" },
  { code: "PPM", name: "Program & Project Management" },
  { code: "LNG", name: "Languages" },
] as const;
export type SkillDomainCode = (typeof SKILL_DOMAINS)[number]["code"];
const DOMAIN_NAME = new Map<string, string>(SKILL_DOMAINS.map((d) => [d.code, d.name]));
const DOMAIN_ORDER = new Map<string, number>(SKILL_DOMAINS.map((d, i) => [d.code, i]));

export const SKILL_TYPES = ["Domain", "Technical", "Standard", "Regulatory", "Method", "Tool", "Soft", "Language"] as const;
export type SkillType = (typeof SKILL_TYPES)[number];
export type SkillStatus = "Active" | "Retired";

export type CatalogSkill = {
  id: string; // stable key, never reused: PRG-04-02
  domain: string; // domain code, first part of the id
  category: string;
  name: string;
  type: string;
  description: string;
  status: SkillStatus;
};

export const MAX_SKILL_NAME = 100;
export const MAX_SKILL_CATEGORY = 80;
export const MAX_SKILL_DESCRIPTION = 200;

export const domainOf = (skillId: string) => skillId.slice(0, 3);
export const domainName = (code: string) => DOMAIN_NAME.get(code) ?? code;

// Same scale for every skill. Level 0 (none) is simply "not rated".
export const SKILL_LEVELS = [
  { level: 1, label: "Awareness", definition: "Understands the concepts and vocabulary, has followed training. No hands-on delivery yet.", staffing: "Not staffable on this skill" },
  { level: 2, label: "Working", definition: "Has applied the skill on real work under guidance. Needs review.", staffing: "Staffable as junior, with support" },
  { level: 3, label: "Practitioner", definition: "Applies the skill independently and reliably, end to end, at standard complexity.", staffing: "Staffable autonomously" },
  { level: 4, label: "Expert", definition: "Handles complex or novel cases, leads others, defines the approach, reviews others' work.", staffing: "Lead, reviewer or subject-matter expert" },
  { level: 5, label: "Authority", definition: "Recognised beyond the client: shapes standards or practice, publishes, speaks, sits on industry working groups.", staffing: "Thought leader, advisory" },
] as const;
export type SkillLevel = 1 | 2 | 3 | 4 | 5;
export const levelLabel = (level: number) => SKILL_LEVELS.find((l) => l.level === level)?.label ?? "";
// Languages use the same five steps, read as CEFR levels.
export const LANGUAGE_LEVELS: Record<SkillLevel, string> = { 1: "A2", 2: "B1", 3: "B2", 4: "C1", 5: "C2 / native" };

export const LAST_USED = { C: "Current (under 1 year)", R: "Recent (1 to 3 years)", D: "Dated (over 3 years)" } as const;
export type LastUsed = keyof typeof LAST_USED;
export const INTEREST = { W: "Wants more of it", N: "Neutral", P: "Prefers not" } as const;
export type Interest = keyof typeof INTEREST;
export const MAX_SKILL_EVIDENCE = 160;
export const MAX_SKILL_YEARS = 60;

export type SkillRating = {
  level: SkillLevel;
  years: number | null;
  lastUsed: LastUsed | "";
  interest: Interest | "";
  evidence: string;
};
export type SkillRatings = Record<string, SkillRating>;
export type StoredSkillRatings = {
  ratings: SkillRatings;
  // Roles the member says they can take (names from ROLE_PROFILES).
  roles: string[];
  updatedOn: string;
  updatedBy: "member" | "team" | "";
};

/* ------------------------------------------------------------------ roles */

// The typical HTP42 roles, each with its core skills and the level a client
// expects for them. A member picks the roles they can take; the core skills
// are then the first ones to rate.
export type RoleProfile = { name: string; skills: { id: string; minLevel: number }[] };
export const ROLE_PROFILES: RoleProfile[] = (roleSeed as [string, [string, number][]][]).map(([name, skills]) => ({
  name,
  skills: skills.map(([id, minLevel]) => ({ id, minLevel })),
}));
const ROLE_NAMES = new Set(ROLE_PROFILES.map((r) => r.name));

// Known roles only, in the framework's order, each once.
export function cleanRoles(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const wanted = new Set(input.filter((x): x is string => typeof x === "string" && ROLE_NAMES.has(x)));
  return ROLE_PROFILES.map((r) => r.name).filter((n) => wanted.has(n));
}

// For the chosen roles: each core skill with the highest level expected of it.
export function roleSkillLevels(roles: string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of ROLE_PROFILES) {
    if (!roles.includes(r.name)) continue;
    for (const s of r.skills) out.set(s.id, Math.max(out.get(s.id) ?? 0, s.minLevel));
  }
  return out;
}

/* ---------------------------------------------------------------- catalog */

// The catalog as delivered with the framework (303 skills, all active).
export function seedCatalog(): CatalogSkill[] {
  return (seed as string[][]).map(([id, category, name, type, description]) => ({
    id,
    domain: domainOf(id),
    category,
    name,
    type,
    description,
    status: "Active",
  }));
}

export function compareSkillIds(a: string, b: string): number {
  const [da, ca, na] = a.split("-");
  const [db, cb, nb] = b.split("-");
  return (
    (DOMAIN_ORDER.get(da) ?? 99) - (DOMAIN_ORDER.get(db) ?? 99) ||
    Number(ca) - Number(cb) ||
    Number(na) - Number(nb) ||
    a.localeCompare(b)
  );
}

// The delivered catalog with the team's changes on top: a changed skill
// replaces the delivered one with the same id, a new id is an added skill.
export function mergeCatalog(base: CatalogSkill[], changes: CatalogSkill[]): CatalogSkill[] {
  const byId = new Map(base.map((s) => [s.id, s]));
  for (const c of changes) if (isSkillId(c.id)) byId.set(c.id, c);
  return [...byId.values()].sort((a, b) => compareSkillIds(a.id, b.id));
}

export const isSkillId = (id: string) => /^[A-Z]{3}-\d{2,3}-\d{2,3}$/.test(id) && DOMAIN_NAME.has(domainOf(id));

// The id for a skill added to `category` of a domain: the category keeps its
// number (a new category takes the next one), the skill takes the next number
// in it. Numbers are never reused, retired skills included.
export function nextSkillId(catalog: CatalogSkill[], domain: string, category: string): string {
  const inDomain = catalog.filter((s) => s.domain === domain);
  const wanted = category.trim().toLowerCase();
  const sameCategory = inDomain.filter((s) => s.category.trim().toLowerCase() === wanted);
  const pad = (n: number) => String(n).padStart(2, "0");
  const categoryNo = sameCategory.length
    ? Number(sameCategory[0].id.split("-")[1])
    : Math.max(0, ...inDomain.map((s) => Number(s.id.split("-")[1]))) + 1;
  const skillNo =
    Math.max(0, ...inDomain.filter((s) => Number(s.id.split("-")[1]) === categoryNo).map((s) => Number(s.id.split("-")[2]))) + 1;
  return `${domain}-${pad(categoryNo)}-${pad(skillNo)}`;
}

/* ---------------------------------------------------------------- ratings */

// Whatever came in (a form, a stored value), reduced to valid ratings of
// skills that exist. Level 0 or no level means "not rated" and is dropped.
export function cleanSkillRatings(input: unknown, validIds: ReadonlySet<string>): SkillRatings {
  const out: SkillRatings = {};
  if (!input || typeof input !== "object") return out;
  for (const [id, raw] of Object.entries(input as Record<string, unknown>)) {
    if (!validIds.has(id) || !raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const level = Number(r.level);
    if (!Number.isInteger(level) || level < 1 || level > 5) continue;
    const years = r.years === null || r.years === undefined || r.years === "" ? NaN : Number(r.years);
    out[id] = {
      level: level as SkillLevel,
      years: Number.isFinite(years) && years >= 0 ? Math.min(MAX_SKILL_YEARS, Math.round(years * 2) / 2) : null,
      lastUsed: r.lastUsed === "C" || r.lastUsed === "R" || r.lastUsed === "D" ? r.lastUsed : "",
      interest: r.interest === "W" || r.interest === "N" || r.interest === "P" ? r.interest : "",
      evidence: typeof r.evidence === "string" ? r.evidence.replace(/\s+/g, " ").trim().slice(0, MAX_SKILL_EVIDENCE) : "",
    };
  }
  return out;
}

// Stored compactly in one text field of the member:
// {"v":1,"on":"2027-01-04","by":"member","ro":["Biostatistician"],"r":{"PRG-04-02":{"l":4,"y":8,"u":"C","i":"W","e":"Phase 3 ADaM lead"}}}
export function serializeSkillRatings(
  ratings: SkillRatings,
  updatedOn: string,
  updatedBy: "member" | "team",
  roles: string[] = [],
): string {
  const r: Record<string, Record<string, unknown>> = {};
  for (const id of Object.keys(ratings).sort(compareSkillIds)) {
    const x = ratings[id];
    r[id] = {
      l: x.level,
      ...(x.years != null ? { y: x.years } : {}),
      ...(x.lastUsed ? { u: x.lastUsed } : {}),
      ...(x.interest ? { i: x.interest } : {}),
      ...(x.evidence ? { e: x.evidence } : {}),
    };
  }
  const ro = cleanRoles(roles);
  return JSON.stringify({ v: 1, on: updatedOn, by: updatedBy, ...(ro.length ? { ro } : {}), r });
}

export function parseSkillRatings(json: string): StoredSkillRatings {
  const empty: StoredSkillRatings = { ratings: {}, roles: [], updatedOn: "", updatedBy: "" };
  if (!json) return empty;
  try {
    const data = JSON.parse(json) as { on?: unknown; by?: unknown; ro?: unknown; r?: Record<string, Record<string, unknown>> };
    if (!data || typeof data !== "object" || !data.r || typeof data.r !== "object") return empty;
    const ids = new Set(Object.keys(data.r).filter(isSkillId));
    const long: Record<string, unknown> = {};
    for (const id of ids) {
      const x = data.r[id] ?? {};
      long[id] = { level: x.l, years: x.y, lastUsed: x.u, interest: x.i, evidence: x.e };
    }
    return {
      ratings: cleanSkillRatings(long, ids),
      roles: cleanRoles(data.ro),
      updatedOn: typeof data.on === "string" ? data.on : "",
      updatedBy: data.by === "member" || data.by === "team" ? data.by : "",
    };
  } catch {
    return empty;
  }
}

export type RatedSkill = { skill: CatalogSkill; rating: SkillRating };

// A member's rated skills that still exist in the catalog, strongest first.
export function ratedSkills(ratings: SkillRatings, byId: ReadonlyMap<string, CatalogSkill>): RatedSkill[] {
  const out: RatedSkill[] = [];
  for (const [id, rating] of Object.entries(ratings)) {
    const skill = byId.get(id);
    if (skill) out.push({ skill, rating });
  }
  return out.sort((a, b) => b.rating.level - a.rating.level || compareSkillIds(a.skill.id, b.skill.id));
}

/* ----------------------------------------------------------------- search */

const LEVEL_WEIGHT = [0, 6, 7.5, 9, 10, 11];

// What the network search reads for a member's rated skills. A higher level
// counts for more, a skill not used for over three years for a little less,
// and the skill's keywords, category and domain count for less than its name.
// The label says the level, so a result explains itself.
export function skillSearchFields(
  ratings: SkillRatings,
  byId: ReadonlyMap<string, CatalogSkill>,
  minLevel = 1,
): SearchField[] {
  const out: SearchField[] = [];
  for (const { skill, rating } of ratedSkills(ratings, byId)) {
    if (rating.level < minLevel) continue;
    const weight = LEVEL_WEIGHT[rating.level] * (rating.lastUsed === "D" ? 0.85 : 1);
    const label = `Skill, ${levelLabel(rating.level)} (${rating.level})`;
    out.push({ label, text: skill.name, weight });
    out.push({
      label,
      text: `${skill.name}: ${[skill.description, skill.category, domainName(skill.domain)].filter(Boolean).join(" · ")}`,
      weight: weight * 0.45,
    });
  }
  return out;
}
