import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePartnerTierSession } from "@/lib/auth";
import { apiError, zodMessage } from "@/lib/errors";
import { MAX_SKILLS, MAX_SKILL_LENGTH, getMemberById, setMemberSkills } from "@/lib/airtable";

export const runtime = "nodejs";

const schema = z.object({
  skills: z.array(z.string().max(MAX_SKILL_LENGTH * 2)).max(MAX_SKILLS * 2),
});

// Replace a member's skills. Open to admins and partners (the Partner network
// page and the admin Members page both edit skills); Members cannot.
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requirePartnerTierSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  if (!/^rec[A-Za-z0-9]{14}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });

  try {
    const member = await getMemberById(id);
    if (!member) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const skills = await setMemberSkills(id, parsed.data.skills);
    return NextResponse.json({ skills });
  } catch (e) {
    return apiError(e, "save the skills");
  }
}
