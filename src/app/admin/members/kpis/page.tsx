import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { PageTabs, NETWORK_TABS } from "@/components/page-tabs";
import { listAllMembers, listAllStaffings, listPayments, listProjects } from "@/lib/airtable";
import { buildNetworkKpis } from "@/lib/network-kpis";
import { loadRetributionStore } from "@/lib/retribution-store";
import { NetworkKpisView } from "./kpis-client";

export const dynamic = "force-dynamic";

export default async function NetworkKpisPage() {
  const access = await requireAdminPage("members");
  if (!access) redirect("/admin");

  const [members, staffings, projects, payments, store] = await Promise.all([
    listAllMembers(),
    listAllStaffings(),
    listProjects(),
    listPayments(),
    // Client day rates entered in a project's retribution set-up, when there are any.
    loadRetributionStore().catch(() => null),
  ]);

  const clientRates: Record<string, number> = {};
  for (const setup of store?.projects.values() ?? []) Object.assign(clientRates, setup.clientRates ?? {});

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const kpis = buildNetworkKpis({
    today,
    clientRates,
    members: members.map((m) => ({
      id: m.id,
      name: m.fullName || m.memberCode,
      status: m.status,
      tier: m.networkLevel,
      currency: m.currency || "EUR",
      htp42DailyRate: m.htp42DailyRate,
    })),
    staffings: staffings.map((s) => ({
      id: s.id,
      memberId: s.memberRecordIds[0] ?? "",
      projectCode: s.projectCode,
      ratePerDay: s.ratePerDay,
      currency: s.currency || "EUR",
      fxToEur: s.fxToEur,
      daysAllocated: s.daysAllocated,
      startDate: s.startDate,
      endDate: s.endDate,
    })),
    projects: projects.map((p) => ({
      id: p.id,
      code: p.projectCode,
      name: p.projectName,
      type: p.type,
      currency: p.currency || "EUR",
      fxToEur: p.fxToEur,
      totalAmount: p.totalAmount,
    })),
    payments: payments.map((p) => ({
      direction: p.direction,
      type: p.type,
      status: p.paymentStatus,
      projectId: p.projectRecordIds[0] ?? "",
      invoiceDate: p.invoiceDate,
      value: p.invoiceValue,
      currency: p.invoiceCurrency || "EUR",
      fxToEur: p.fxRateToEur,
      valueEur: p.invoiceValueEur,
    })),
  });

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <PageTabs tabs={NETWORK_TABS} />
      <NetworkKpisView kpis={kpis} />
    </main>
  );
}
