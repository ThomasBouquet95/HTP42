import { notFound, redirect } from "next/navigation";
import { listSkillCatalogSafe } from "@/lib/skills-catalog-store";
import { getSession } from "@/lib/auth";
import { canAccessPartnerTier } from "@/lib/session";
import {
  CANDIDATE_STATUSES,
  CURRENCIES,
  NETWORK_LEVELS,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  listAllMembers,
  listAllStaffings,
  listCandidates,
  listClients,
  listOpportunities,
  listProjects,
} from "@/lib/airtable";
import { loadRetributionData, personalRetribution } from "@/lib/retribution-server";
import { PartnerBusiness, PartnerFinance, PartnerNetwork } from "../partner-workspace";
import { PartnerPartsNav } from "../parts-nav";

export const dynamic = "force-dynamic";

// Whose rate the Partner network page hides. Display rule only: nothing
// changes in Airtable.
function rateIsConfidential(m: { role: string; memberCode: string }): boolean {
  return m.role === "Partner" || m.memberCode.trim().toUpperCase() === "BOUPA1";
}

// The Partner space has three parts, each its own URL so the sidebar can link
// straight to it: Network (members + candidates), Business (projects +
// opportunities) and Finance (empty for now).
export default async function PartnerSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!canAccessPartnerTier(session.role)) redirect("/dashboard");
  const { section } = await params;

  let body: React.ReactNode;
  if (section === "network") {
    const [members, staffings, candidates, catalog] = await Promise.all([
      listAllMembers(),
      listAllStaffings(),
      listCandidates(),
      listSkillCatalogSafe(),
    ]);
    body = (
      <PartnerNetwork
        // Partners get the directory only: internal notes, rates and bank details
        // are blanked server-side so they never reach the browser.
        members={members.map((m) => ({
          ...m,
          internalNote: "",
          internalNotes: [],
          // Rates of partners and of the founder are confidential on this page:
          // the figure is removed here and the page shows "Confidential".
          dailyRate: rateIsConfidential(m) ? null : m.dailyRate,
          htp42DailyRate: null,
          bankAccountName: "",
          bankAccountAddress: "",
          iban: "",
          billingCompanyName: "",
          billingCompanyCountry: "",
          billingCompanyAddress: "",
        }))}
        confidentialRateIds={members.filter(rateIsConfidential).map((m) => m.id)}
        catalog={catalog}
        staffings={staffings.map((s) => ({
          memberRecordIds: s.memberRecordIds,
          status: s.status,
          projectCode: s.projectCode,
          projectName: s.projectName,
        }))}
        levels={NETWORK_LEVELS}
        candidates={candidates}
        candidateStatuses={CANDIDATE_STATUSES}
      />
    );
  } else if (section === "business") {
    const [projects, clients, opportunities, members, staffings] = await Promise.all([
      listProjects(),
      listClients(),
      listOpportunities(),
      listAllMembers(),
      listAllStaffings(),
    ]);
    const memberById = new Map(members.map((m) => [m.id, m]));
    body = (
      <PartnerBusiness
        // Internal (INT-…) projects are not partner business, and contract
        // value and purchase order stay on the admin side.
        projects={projects
          .filter((p) => !p.projectCode.trim().toUpperCase().startsWith("INT"))
          .map((p) => ({ ...p, totalAmount: null, totalAmountEur: null, purchaseOrder: "", purchaseOrderPdf: null }))}
        clients={clients.map((c) => ({ id: c.id, code: c.clientCode, name: c.clientName }))}
        opportunities={opportunities}
        currencies={CURRENCIES}
        projectTypes={PROJECT_TYPES}
        projectStatuses={PROJECT_STATUSES}
        memberOpts={members.map((m) => ({ id: m.id, code: m.memberCode, name: m.fullName }))}
        // Who is staffed on each project. Names, roles and dates only: rates,
        // days and amounts stay on the admin side.
        team={staffings.flatMap((s) =>
          s.memberRecordIds.map((id) => {
            const m = memberById.get(id);
            return {
              projectCode: s.projectCode,
              memberId: id,
              name: m?.fullName || m?.memberCode || "—",
              photoUrl: m?.photo?.thumbUrl ?? m?.photo?.url ?? null,
              role: s.roleInProject || "",
              lead: s.projectRole === "Project Manager",
              status: s.status || "",
              startDate: s.startDate,
              endDate: s.endDate,
            };
          }),
        )}
      />
    );
  } else if (section === "finance") {
    // Only this person's own lines leave the server.
    const retribution = await loadRetributionData();
    body = <PartnerFinance lines={personalRetribution(retribution, session.sub)} />;
  } else {
    notFound();
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <PartnerPartsNav />
      {body}
    </main>
  );
}
