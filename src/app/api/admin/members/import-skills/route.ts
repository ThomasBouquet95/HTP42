import { NextResponse } from "next/server";
import { requireAdminAction } from "@/lib/auth";
import { apiError } from "@/lib/errors";
import { cleanSkills, listAllMembers, setMemberSkills } from "@/lib/airtable";
import { SKILLS_IMPORT } from "@/lib/skills-import-2026-12";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// ONE-OFF: load the member skills from the December 2026 spreadsheet.
//   GET /api/admin/members/import-skills           preview, changes nothing
//   GET /api/admin/members/import-skills?apply=1   write them
// Skills a member already has are kept; the spreadsheet's skills are added
// after them, without duplicates. Running it twice changes nothing the second
// time. Delete this route and lib/skills-import-2026-12.ts once it has run.
export async function GET(request: Request) {
  const session = await requireAdminAction("members", "edit");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const apply = new URL(request.url).searchParams.get("apply") === "1";

  try {
    const members = await listAllMembers();
    const byCode = new Map(members.map((m) => [m.memberCode.trim().toUpperCase(), m]));
    const unknownCodes: string[] = [];
    const changes: { code: string; name: string; before: number; after: number; added: string[] }[] = [];
    let unchanged = 0;

    for (const [code, incoming] of Object.entries(SKILLS_IMPORT)) {
      const m = byCode.get(code.trim().toUpperCase());
      if (!m) {
        unknownCodes.push(code);
        continue;
      }
      const merged = cleanSkills([...m.skills, ...incoming]);
      const added = merged.filter((s) => !m.skills.some((x) => x.toLowerCase() === s.toLowerCase()));
      if (added.length === 0) {
        unchanged += 1;
        continue;
      }
      if (apply) await setMemberSkills(m.id, merged);
      changes.push({ code, name: m.fullName, before: m.skills.length, after: merged.length, added });
    }

    return NextResponse.json({
      mode: apply ? "applied" : "preview (add ?apply=1 to write)",
      inSpreadsheet: Object.keys(SKILLS_IMPORT).length,
      membersUpdated: apply ? changes.length : 0,
      membersToUpdate: apply ? 0 : changes.length,
      alreadyUpToDate: unchanged,
      skillsAdded: changes.reduce((s, c) => s + c.added.length, 0),
      unknownCodes,
      changes,
    });
  } catch (e) {
    return apiError(e, "import the skills");
  }
}
