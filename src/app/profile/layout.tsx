import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { appShellData } from "@/lib/app-shell-data";
import { canAccessPartnerTier } from "@/lib/session";
import { AppShell } from "@/components/app-shell";

export default async function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  // Profile is partner-tier (Admins + Partners). Members land on Home.
  if (!canAccessPartnerTier(session.role)) redirect("/dashboard");
  const shell = await appShellData(session);
  return (
    <AppShell session={session} {...shell}>
      {children}
    </AppShell>
  );
}
