"use client";

import { useState } from "react";
import type {
  CandidateRecord,
  CandidateStatus,
  Currency,
  MemberAdminRecord,
  NetworkLevel,
  OpportunityRecord,
  ProjectRecord,
  ProjectStatus,
  ProjectType,
} from "@/lib/airtable";
import { CandidatesClient } from "@/app/admin/candidates/candidates-client";
import { OpportunitiesClient } from "@/app/admin/opportunities/opportunities-client";
import { PageHeader } from "@/components/page-header";
import { PartnerMembers } from "./members-readonly";
import { PartnerProjects, type ProjectTeamEntry } from "./projects-readonly";

type LinkOpt = { id: string; code: string; name: string };
type StaffingLite = { memberRecordIds: string[]; status: string; projectCode: string; projectName: string };

// One underline tab row per part; the lock marks a read-only tab.
function Tabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: { key: T; label: string; count: number; readOnly?: boolean }[];
}) {
  return (
    <div role="tablist" className="flex items-center gap-5 border-b border-slate-200">
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            title={t.readOnly ? "Read-only" : "You can add and edit here"}
            className={`-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2 pt-1 text-xs font-medium transition-colors ${
              active ? "border-brand-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
            <span className="text-xs font-normal tabular-nums text-slate-400">{t.count}</span>
            {t.readOnly ? (
              <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-slate-300" aria-label="Read-only">
                <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
                <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
              </svg>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

// Network: who is in the network (read-only) and who might join (editable).
export function PartnerNetwork({
  members,
  confidentialRateIds,
  staffings,
  levels,
  candidates,
  candidateStatuses,
}: {
  confidentialRateIds: string[];
  members: MemberAdminRecord[];
  staffings: StaffingLite[];
  levels: readonly NetworkLevel[];
  candidates: CandidateRecord[];
  candidateStatuses: readonly CandidateStatus[];
}) {
  const [tab, setTab] = useState<"members" | "candidates">("members");
  return (
    <div className="space-y-4">
      <PageHeader title="Network" subtitle="· members and candidates" className="!mb-0" />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "members", label: "Members", count: members.length, readOnly: true },
          { key: "candidates", label: "Candidates", count: candidates.length },
        ]}
      />
      {tab === "members" ? (
        <PartnerMembers members={members} confidentialRateIds={confidentialRateIds} staffings={staffings} levels={levels} />
      ) : (
        <CandidatesClient candidates={candidates} statuses={candidateStatuses} />
      )}
    </div>
  );
}

// Business: running projects (read-only) and the opportunity pipeline (editable).
export function PartnerBusiness({
  projects,
  clients,
  opportunities,
  currencies,
  projectTypes,
  projectStatuses,
  memberOpts,
  team,
}: {
  team: ProjectTeamEntry[];
  projects: ProjectRecord[];
  clients: LinkOpt[];
  opportunities: OpportunityRecord[];
  currencies: readonly Currency[];
  projectTypes: readonly ProjectType[];
  projectStatuses: readonly ProjectStatus[];
  memberOpts: LinkOpt[];
}) {
  const [tab, setTab] = useState<"projects" | "opportunities">("opportunities");
  return (
    <div className="space-y-4">
      <PageHeader title="Business" subtitle="· opportunities and projects" className="!mb-0" />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "opportunities", label: "Opportunities", count: opportunities.length },
          { key: "projects", label: "Projects", count: projects.length, readOnly: true },
        ]}
      />
      {tab === "projects" ? (
        <PartnerProjects projects={projects} clients={clients} team={team} />
      ) : (
        <OpportunitiesClient
          opportunities={opportunities}
          clients={clients}
          members={memberOpts}
          currencies={currencies}
          projectTypes={projectTypes}
          projectStatuses={projectStatuses}
        />
      )}
    </div>
  );
}

// Finance: reserved; nothing to show yet.
export function PartnerFinance() {
  return (
    <div className="space-y-4">
      <PageHeader title="Finance" className="!mb-0" />
      <div className="rounded-lg border border-dashed border-slate-300 px-6 py-16 text-center">
        <p className="text-sm font-medium text-slate-700">Nothing here yet</p>
        <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
          Partner finance views will appear in this section.
        </p>
      </div>
    </div>
  );
}
