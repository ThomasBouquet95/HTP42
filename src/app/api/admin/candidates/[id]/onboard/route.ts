import { NextResponse } from "next/server";
import { requirePartnerTierSession } from "@/lib/auth";
import { onboardCandidateAsMember } from "@/lib/airtable";
import { apiError } from "@/lib/errors";

export const runtime = "nodejs";

// Turn a candidate into a Network Member with no data re-entry. Part of the
// candidate pipeline, so the partner tier (Admins + Partners) may do it — even
// though partners can't otherwise edit existing member records.
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requirePartnerTierSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  try {
    const result = await onboardCandidateAsMember(id);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ memberId: result.memberId, memberCode: result.memberCode });
  } catch (e) {
    return apiError(e, "onboard the candidate");
  }
}
