import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { apiError, zodMessage } from "@/lib/errors";
import { MAX_AVAILABILITY_NOTE, listMyProjects, setOwnAvailability } from "@/lib/airtable";
import { autoWeeks, buildStoredWeeks, overallStatus, upcomingMondays } from "@/lib/availability-weeks";

export const runtime = "nodejs";

const schema = z.object({
  // Monday (yyyy-mm-dd) of each coming week -> free / partly / busy.
  weeks: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.enum(["A", "P", "N"])),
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
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    // Only the coming weeks are kept, and only the ones that differ from what
    // the member's staffings suggest are remembered as their own choice.
    const mondays = upcomingMondays(today);
    const projects = await listMyProjects(session.sub, session.memberCode);
    const auto = autoWeeks(mondays, projects.flatMap((p) => p.staffings));
    const { json, effective } = buildStoredWeeks(mondays, parsed.data.weeks, auto);
    const status = overallStatus(mondays.map((m) => effective[m]));
    const saved = await setOwnAvailability(session.sub, status, parsed.data.note, json);
    return NextResponse.json({ ...saved, weeks: effective });
  } catch (e) {
    return apiError(e, "save your availability");
  }
}
