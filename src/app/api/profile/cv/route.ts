import { NextResponse } from "next/server";
import { requirePartnerTierSession } from "@/lib/auth";
import { uploadMemberAttachment, clearMemberAttachment, memberSelfView } from "@/lib/airtable";
import { hasPdfSignature, hasWordSignature } from "@/lib/file-signatures";
import { apiError } from "@/lib/errors";

const MAX_BYTES = 1 * 1024 * 1024;
const ALLOWED_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await requirePartnerTierSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "CV must be 1 MB or smaller." }, { status: 400 });
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json({ error: "CV must be a PDF or Word document." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasPdfSignature(buffer) && !hasWordSignature(buffer)) {
    return NextResponse.json(
      { error: "CV must be a valid PDF or Word document." },
      { status: 400 },
    );
  }
  const base64 = buffer.toString("base64");

  try {
    const updated = await uploadMemberAttachment(
      session.sub,
      "cv",
      file.name || "cv",
      file.type,
      base64,
    );
    return NextResponse.json({ member: updated ? memberSelfView(updated) : updated });
  } catch (e) {
    return apiError(e, "replace your CV");
  }
}

export async function DELETE() {
  const session = await requirePartnerTierSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  try {
    const updated = await clearMemberAttachment(session.sub, "cv");
    return NextResponse.json({ member: updated ? memberSelfView(updated) : updated });
  } catch (e) {
    return apiError(e, "remove your CV");
  }
}
