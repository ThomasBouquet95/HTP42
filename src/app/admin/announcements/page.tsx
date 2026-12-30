import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { PageTabs, NETWORK_TABS } from "@/components/page-tabs";
import { listAnnouncements } from "@/lib/announcements";
import { AnnouncementsClient } from "./announcements-client";

export const dynamic = "force-dynamic";

export default async function AdminAnnouncementsPage() {
  // Part of the Network pages: follows the Members page permission.
  const access = await requireAdminPage("members");
  if (!access) redirect("/admin");

  const announcements = await listAnnouncements();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <PageTabs tabs={NETWORK_TABS} />
      <AnnouncementsClient initial={announcements} today={today} canEdit={access.canEdit} />
    </main>
  );
}
