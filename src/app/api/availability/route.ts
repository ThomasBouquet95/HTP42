import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { apiError, zodMessage } from "@/lib/errors";
import { MAX_AVAILABILITY_NOTE, setOwnAvailability } from "@/lib/airtable";

export const runtime = "nodejs";

const schema = z.object({
  status: z.enum(["Available", "Partial", "Not available"]),
  note: z.string().trim().max(MAX_AVAILABILITY_NOTE).default(""),
});

// A signed-in user tells the team their own availability, from the home page.
// Open to every role; it only ever writes the caller's own record.
export async function PUT(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  try {
    const saved = await setOwnAvailability(session.sub, parsed.data.status, parsed.data.note);
    return NextResponse.json(saved);
  } catch (e) {
    return apiError(e, "save your availability");
  }
}
