import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { appShellData } from "@/lib/app-shell-data";
import { AppShell } from "@/components/app-shell";

export default async function TimesheetsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  const shell = await appShellData(session);
  return (
    <AppShell session={session} {...shell}>
      {children}
    </AppShell>
  );
}
