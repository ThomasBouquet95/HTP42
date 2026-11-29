import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth";
import { appShellData } from "@/lib/app-shell-data";
import { AppShell } from "@/components/app-shell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdminSession();
  if (!session) redirect("/dashboard");
  const shell = await appShellData(session);
  return (
    <AppShell session={session} {...shell}>
      {children}
    </AppShell>
  );
}
