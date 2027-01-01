import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminAction } from "@/lib/auth";
import { apiError, zodMessage } from "@/lib/errors";
import { listSkillCatalog, saveCatalogSkill } from "@/lib/skills-catalog-store";
import {
  MAX_SKILL_CATEGORY,
  MAX_SKILL_DESCRIPTION,
  MAX_SKILL_NAME,
  SKILL_DOMAINS,
  SKILL_TYPES,
  nextSkillId,
} from "@/lib/skills-framework";

export const runtime = "nodejs";

const content = z.object({
  category: z.string().trim().min(1, "The category is required.").max(MAX_SKILL_CATEGORY),
  name: z.string().trim().min(1, "The skill name is required.").max(MAX_SKILL_NAME),
  type: z.enum(SKILL_TYPES),
  description: z.string().trim().max(MAX_SKILL_DESCRIPTION).default(""),
});
const domainCodes = SKILL_DOMAINS.map((d) => d.code) as [string, ...string[]];

// The catalog is managed with the Network pages: Members page permission.
const gate = () => requireAdminAction("members", "edit");
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Add a skill. Its id is given here: the next number in its category.
export async function POST(request: Request) {
  const session = await gate();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = content.extend({ domain: z.enum(domainCodes) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  try {
    const catalog = await listSkillCatalog();
    const { domain, ...rest } = parsed.data;
    if (catalog.some((s) => s.domain === domain && sameName(s.name, rest.name))) {
      return NextResponse.json({ error: "This domain already has a skill with that name." }, { status: 400 });
    }
    const skill = await saveCatalogSkill(
      { id: nextSkillId(catalog, domain, rest.category), domain, ...rest, status: "Active" },
      session.fullName || session.memberCode,
    );
    return NextResponse.json({ skill });
  } catch (e) {
    return apiError(e, "add the skill");
  }
}

// Edit a skill, retire it or bring it back. Its id, and so its domain and
// category, never change.
export async function PUT(request: Request) {
  const session = await gate();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = content
    .extend({ id: z.string().max(16), status: z.enum(["Active", "Retired"]) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  try {
    const catalog = await listSkillCatalog();
    const current = catalog.find((s) => s.id === parsed.data.id);
    if (!current) return NextResponse.json({ error: "Skill not found." }, { status: 404 });
    if (catalog.some((s) => s.id !== current.id && s.domain === current.domain && sameName(s.name, parsed.data.name))) {
      return NextResponse.json({ error: "This domain already has a skill with that name." }, { status: 400 });
    }
    const skill = await saveCatalogSkill({ ...current, ...parsed.data, category: current.category }, session.fullName || session.memberCode);
    return NextResponse.json({ skill });
  } catch (e) {
    return apiError(e, "save the skill");
  }
}
