import { NextResponse } from "next/server";
import { requirePartnerTierSession } from "@/lib/auth";
import {
  createOpportunity,
  type Currency,
  type OpportunityStage,
  type OpportunityStatus,
  type ProjectType,
} from "@/lib/airtable";
import { opportunitySchema } from "./schema";
import { apiError, zodMessage } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await requirePartnerTierSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = opportunitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }
  const d = parsed.data;
  try {
    const id = await createOpportunity({
      title: d.title,
      clientRecordIds: d.clientRecordIds,
      stage: d.stage as OpportunityStage | "",
      status: d.status as OpportunityStatus | "",
      statusNote: d.statusNote,
      contact: d.contact,
      description: d.description,
      estimatedValue: d.estimatedValue ?? null,
      expectedBenefit: d.expectedBenefit ?? null,
      estimatedDays: d.estimatedDays ?? null,
      type: d.type as ProjectType | "",
      currency: d.currency as Currency | "",
      expectedStart: d.expectedStart ?? null,
    });
    return NextResponse.json({ id });
  } catch (e) {
    return apiError(e, "save the opportunity");
  }
}
