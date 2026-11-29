import { redirect } from "next/navigation";
import { canAccessAdminPanel, getSession } from "@/lib/auth";
import { getMemberById } from "@/lib/airtable";
import { canAccessPartnerTier } from "@/lib/session";
import { AppHeader } from "@/components/app-header";

export default async function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  // Profile is partner-tier (Admins + Partners). Members land on Home.
  if (!canAccessPartnerTier(session.role)) redirect("/dashboard");
  const member = await getMemberById(session.sub);
  const photoUrl = member?.photo?.url ?? session.photoUrl ?? null;
  const canAccessAdmin = await canAccessAdminPanel(session);
  return (
    <>
      <AppHeader session={session} photoUrl={photoUrl} canAccessAdmin={canAccessAdmin} />
      {children}
    </>
  );
}
