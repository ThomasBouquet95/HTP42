import { findActiveMemberByEmail } from "./airtable";
import { canAccessAdminPanel } from "./auth";
import type { SessionPayload } from "./session";
import { getAdminNavCategories, type SidebarNavCategory } from "./sidebar-nav";

export type AppShellData = {
  photoUrl: string | null;
  canAccessAdmin: boolean;
  adminCategories: SidebarNavCategory[];
};

// One call every authenticated layout makes to feed the sidebar (AppShell):
// the member photo, whether the admin section shows, and — for admins — the
// permission-filtered admin nav.
export async function appShellData(session: SessionPayload): Promise<AppShellData> {
  const [member, canAccessAdmin] = await Promise.all([
    // Same cached lookup the page gates use, so the sidebar adds no extra read.
    findActiveMemberByEmail(session.email),
    canAccessAdminPanel(session),
  ]);
  const adminCategories = canAccessAdmin ? await getAdminNavCategories(session) : [];
  return {
    photoUrl: member?.photo?.thumbUrl ?? member?.photo?.url ?? session.photoUrl ?? null,
    canAccessAdmin,
    adminCategories,
  };
}
