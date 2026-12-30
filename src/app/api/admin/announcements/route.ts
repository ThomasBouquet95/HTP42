import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminAction } from "@/lib/auth";
import { apiError, zodMessage } from "@/lib/errors";
import { MAX_ANNOUNCEMENT_BODY, MAX_ANNOUNCEMENT_TITLE } from "@/lib/announcement-rules";
import { createAnnouncement, deleteAnnouncement, updateAnnouncement } from "@/lib/announcements";

export const runtime = "nodejs";

const recId = z.string().regex(/^rec[A-Za-z0-9]{14}$/);
const content = z.object({
  title: z.string().trim().min(1, "The title is required.").max(MAX_ANNOUNCEMENT_TITLE),
  body: z.string().trim().max(MAX_ANNOUNCEMENT_BODY).default(""),
  published: z.boolean().default(true),
  expiresOn: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("")]).default(""),
});

// Announcements are managed with the Network pages, so they follow the Members
// page permission.
const gate = () => requireAdminAction("members", "edit");

export async function POST(request: Request) {
  const session = await gate();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = content.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  try {
    const announcement = await createAnnouncement(parsed.data, session.fullName || session.memberCode);
    return NextResponse.json({ announcement });
  } catch (e) {
    return apiError(e, "save the announcement");
  }
}

export async function PUT(request: Request) {
  const session = await gate();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = content.extend({ id: recId }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  try {
    const { id, ...input } = parsed.data;
    const announcement = await updateAnnouncement(id, input);
    return NextResponse.json({ announcement });
  } catch (e) {
    return apiError(e, "save the announcement");
  }
}

export async function DELETE(request: Request) {
  const session = await gate();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = z.object({ id: recId }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  try {
    await deleteAnnouncement(parsed.data.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiError(e, "delete the announcement");
  }
}
