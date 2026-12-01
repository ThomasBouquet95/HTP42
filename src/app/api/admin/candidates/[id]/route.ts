import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePartnerTierSession } from "@/lib/auth";
import {
  CANDIDATE_STATUSES,
  deleteCandidate,
  getCandidateById,
  MIN_REJECTION_REASON,
  rejectCandidate,
  setCandidateStatus,
  updateCandidate,
  type CandidateStatus,
} from "@/lib/airtable";
import { candidateSchema } from "../schema";
import { apiError, zodMessage } from "@/lib/errors";

export const runtime = "nodejs";

// Full update (edit modal).
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requirePartnerTierSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = candidateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }
  const d = parsed.data;
  const REASON_NEEDED = "Please give a reason for rejecting this candidate.";
  try {
    // Rejecting through the edit form needs a reason too. A candidate who is
    // already rejected keeps their reason unless a new one is given.
    const reason = d.rejectionReason.trim();
    let rejectNow = false;
    if (d.status === "Rejected") {
      const current = await getCandidateById(id);
      if (!current) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const alreadyRejected = current.status === "Rejected";
      if (reason.length < MIN_REJECTION_REASON && !alreadyRejected) {
        return NextResponse.json({ error: REASON_NEEDED }, { status: 400 });
      }
      rejectNow = reason.length >= MIN_REJECTION_REASON && reason !== current.rejectionReason;
    }
    await updateCandidate(id, {
      fullName: d.fullName,
      email: d.email,
      phone: d.phone,
      linkedin: d.linkedin,
      country: d.country,
      source: d.source,
      expertise: d.expertise,
      status: d.status as CandidateStatus,
    });
    if (rejectNow) await rejectCandidate(id, reason, session.fullName || session.memberCode);
    else if (d.status !== "Rejected") await setCandidateStatus(id, d.status as CandidateStatus);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiError(e, "save the candidate");
  }
}

// Inline status change from the board (move card between columns).
const patchSchema = z.object({
  status: z.enum(CANDIDATE_STATUSES as [string, ...string[]]),
  reason: z.string().max(2000).optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requirePartnerTierSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }
  try {
    if (parsed.data.status === "Rejected") {
      const reason = (parsed.data.reason ?? "").trim();
      if (reason.length < MIN_REJECTION_REASON) {
        return NextResponse.json(
          { error: "Please give a reason for rejecting this candidate." },
          { status: 400 },
        );
      }
      await rejectCandidate(id, reason, session.fullName || session.memberCode);
    } else {
      await setCandidateStatus(id, parsed.data.status as CandidateStatus);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiError(e, "update the candidate's status");
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requirePartnerTierSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  try {
    await deleteCandidate(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiError(e, "delete the candidate");
  }
}
