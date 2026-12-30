import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { PageTabs, NETWORK_TABS } from "@/components/page-tabs";
import { DEFAULT_NETWORK_LEVEL, NETWORK_LEVELS, listAllMembers, listAllStaffings } from "@/lib/airtable";
import { autoWeeks, effectiveWeeks, parseStoredWeeks, upcomingMondays, type WeekStaffing } from "@/lib/availability-weeks";
import { AvailabilitiesClient, type AvailabilityRow } from "./availabilities-client";

export const dynamic = "force-dynamic";

export default async function AdminAvailabilitiesPage() {
  // Part of the Network pages: follows the Members page permission.
  const access = await requireAdminPage("members");
  if (!access) redirect("/admin");

  const [members, staffings] = await Promise.all([listAllMembers(), listAllStaffings()]);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const mondays = upcomingMondays(today);

  const staffingsByMember = new Map<string, WeekStaffing[]>();
  for (const s of staffings) {
    for (const id of s.memberRecordIds) {
      const list = staffingsByMember.get(id) ?? [];
      list.push({ startDate: s.startDate, endDate: s.endDate, daysAllocated: s.daysAllocated, status: s.status });
      staffingsByMember.set(id, list);
    }
  }

  // Each week is what the member's staffings suggest today, with the weeks the
  // member changed on their home page on top, so the view is always current.
  const rows: AvailabilityRow[] = members
    .filter((m) => m.status === "Active" || m.status === "Partially Active")
    .map((m) => {
      const confirmed = m.availabilitySelfReported && !!m.availabilityWeeks;
      const weeks = effectiveWeeks(
        mondays,
        autoWeeks(mondays, staffingsByMember.get(m.id) ?? []),
        confirmed ? parseStoredWeeks(m.availabilityWeeks).overrides : {},
      );
      return {
        id: m.id,
        name: m.fullName || m.memberCode,
        code: m.memberCode,
        level: m.networkLevel || DEFAULT_NETWORK_LEVEL,
        title: m.title,
        note: m.availability,
        confirmedOn: confirmed ? m.lastAvailabilityCheck : "",
        weeks: weeks.map((w) => ({ monday: w.monday, value: w.value, changed: w.value !== w.auto })),
      };
    })
    // Highest grade first (Platinum to Guest), then by name.
    .sort((a, b) => NETWORK_LEVELS.indexOf(b.level) - NETWORK_LEVELS.indexOf(a.level) || a.name.localeCompare(b.name));

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <PageTabs tabs={NETWORK_TABS} />
      <AvailabilitiesClient rows={rows} />
    </main>
  );
}
