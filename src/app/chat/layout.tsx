import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { canAccessPartnerTier } from "@/lib/session";
import { appShellData } from "@/lib/app-shell-data";
import { AppShell } from "@/components/app-shell";

export default async function ChatLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  // Chat is a partner-tier area; Members have Home and Projects only.
  if (!canAccessPartnerTier(session.role)) redirect("/dashboard");
  const shell = await appShellData(session);
  return (
    <AppShell session={session} {...shell}>
      {children}
    </AppShell>
  );
}
