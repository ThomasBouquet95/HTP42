import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { apiError, zodMessage } from "@/lib/errors";
import { saveSkillRatings } from "@/lib/skill-ratings-server";

export const runtime = "nodejs";

const schema = z.object({
  ratings: z.record(z.string().max(16), z.unknown()),
  roles: z.array(z.string().max(80)).max(40).default([]),
});

// A signed-in user saves their own ratings on the skills framework. Open to
// every role; it only ever writes the caller's own record.
export async function PUT(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  try {
    return NextResponse.json(await saveSkillRatings(session.sub, parsed.data.ratings, parsed.data.roles, "member"));
  } catch (e) {
    return apiError(e, "save your skills");
  }
}
