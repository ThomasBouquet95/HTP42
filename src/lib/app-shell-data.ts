import { canAccessAdminPanel, livePhotoUrl } from "./auth";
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
  const [livePhoto, canAccessAdmin] = await Promise.all([
    // Comes from the session's own access check, so it costs no extra read.
    session.email ? livePhotoUrl(session.email) : null,
    canAccessAdminPanel(session),
  ]);
  const adminCategories = canAccessAdmin ? await getAdminNavCategories(session) : [];
  return {
    photoUrl: livePhoto ?? session.photoUrl ?? null,
    canAccessAdmin,
    adminCategories,
  };
}
