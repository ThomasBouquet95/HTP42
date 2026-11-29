import { getMemberById } from "./airtable";
import { canAccessAdminPanel } from "./auth";
import type { SessionPayload } from "./session";
import { getAdminNavCategories, type SidebarNavCategory } from "@/components/admin-tabs";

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
    getMemberById(session.sub),
    canAccessAdminPanel(session),
  ]);
  const adminCategories = canAccessAdmin ? await getAdminNavCategories(session) : [];
  return {
    photoUrl: member?.photo?.url ?? session.photoUrl ?? null,
    canAccessAdmin,
    adminCategories,
  };
}
