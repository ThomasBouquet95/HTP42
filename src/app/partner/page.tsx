import { redirect } from "next/navigation";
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
import { PartnerWorkspace } from "./partner-workspace";

export const dynamic = "force-dynamic";

export default async function PartnerPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!canAccessPartnerTier(session.role)) redirect("/dashboard");

  const [members, staffings, candidates, projects, clients, opportunities] = await Promise.all([
    listAllMembers(),
    listAllStaffings(),
    listCandidates(),
    listProjects(),
    listClients(),
    listOpportunities(),
  ]);

  // Serializable props only (no Maps) — the workspace rebuilds lookups client-side.
  const staffingsLite = staffings.map((s) => ({
    memberRecordIds: s.memberRecordIds,
    status: s.status,
    projectCode: s.projectCode,
    projectName: s.projectName,
  }));
  const clientOpts = clients.map((c) => ({ id: c.id, code: c.clientCode, name: c.clientName }));
  const memberOpts = members.map((m) => ({ id: m.id, code: m.memberCode, name: m.fullName }));

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <PartnerWorkspace
        members={members}
        staffings={staffingsLite}
        levels={NETWORK_LEVELS}
        candidates={candidates}
        candidateStatuses={CANDIDATE_STATUSES}
        projects={projects}
        clients={clientOpts}
        opportunities={opportunities}
        currencies={CURRENCIES}
        projectTypes={PROJECT_TYPES}
        projectStatuses={PROJECT_STATUSES}
        memberOpts={memberOpts}
      />
    </main>
  );
}
