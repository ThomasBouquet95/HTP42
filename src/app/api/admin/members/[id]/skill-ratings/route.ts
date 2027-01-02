import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminAction } from "@/lib/auth";
import { apiError, zodMessage } from "@/lib/errors";
import { getMemberById } from "@/lib/airtable";
import { saveSkillRatings } from "@/lib/skill-ratings-server";

export const runtime = "nodejs";

const schema = z.object({
  ratings: z.record(z.string().max(16), z.unknown()),
  roles: z.array(z.string().max(80)).max(40).default([]),
});

// An admin corrects or completes a member's ratings on the skills framework.
// Follows the Members page permission.
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminAction("members", "edit");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  if (!/^rec[A-Za-z0-9]{14}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  try {
    const member = await getMemberById(id);
    if (!member) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(await saveSkillRatings(id, parsed.data.ratings, parsed.data.roles, "team"));
  } catch (e) {
    return apiError(e, "save the skills");
  }
}
