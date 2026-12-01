import { NextResponse } from "next/server";
import { requirePartnerTierSession } from "@/lib/auth";
import { createCandidate, MIN_REJECTION_REASON, rejectCandidate, type CandidateStatus } from "@/lib/airtable";
import { candidateCreateSchema } from "./schema";
import { apiError, zodMessage } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await requirePartnerTierSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = candidateCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }
  const d = parsed.data;
  const reason = d.rejectionReason.trim();
  if (d.status === "Rejected" && reason.length < MIN_REJECTION_REASON) {
    return NextResponse.json({ error: "Please give a reason for rejecting this candidate." }, { status: 400 });
  }
  try {
    const id = await createCandidate(
      {
        fullName: d.fullName,
        email: d.email,
        phone: d.phone,
        linkedin: d.linkedin,
        country: d.country,
        source: d.source,
        expertise: d.expertise,
        status: d.status as CandidateStatus,
      },
      d.initialNote,
    );
    if (d.status === "Rejected") await rejectCandidate(id, reason, session.fullName || session.memberCode);
    return NextResponse.json({ id });
  } catch (e) {
    return apiError(e, "save the candidate");
  }
}
