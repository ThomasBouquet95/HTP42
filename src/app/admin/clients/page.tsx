import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { PageTabs, CLIENT_TABS } from "@/components/page-tabs";
import { listClients } from "@/lib/airtable";
import { loadRetributionData } from "@/lib/retribution-server";
import { ClientsAdminClient } from "./clients-client";

export const dynamic = "force-dynamic";

export default async function AdminClientsPage() {
  const access = await requireAdminPage("clients");
  if (!access) redirect("/admin");

  const [clients, retribution] = await Promise.all([listClients(), loadRetributionData()]);
  // Ownership, departments and the projects of each client (for assigning them).
  const accounts = Object.fromEntries(
    retribution.clients.map((c) => [c.id, { structure: c.structure, projects: c.projects }]),
  );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <PageTabs tabs={CLIENT_TABS} />
        <PageHeader title="Clients &amp; partners" subtitle={`· ${clients.length}`} />
        <ClientsAdminClient clients={clients} accounts={accounts} people={retribution.people} canEdit={access.canEdit} />
    </main>
  );
}
