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
import { PartnerProjects } from "./projects-readonly";

type LinkOpt = { id: string; code: string; name: string };
type StaffingLite = {
  memberRecordIds: string[];
  status: string;
  projectCode: string;
  projectName: string;
};

type TabKey = "members" | "candidates" | "projects" | "opportunities";

const TABS: {
  key: TabKey;
  label: string;
  access: "View only" | "Editable";
  icon: (active: boolean) => React.ReactNode;
}[] = [
  { key: "members", label: "Members", access: "View only", icon: () => <PeopleIcon /> },
  { key: "candidates", label: "Candidates", access: "Editable", icon: () => <SparkIcon /> },
  { key: "projects", label: "Projects", access: "View only", icon: () => <FolderIcon /> },
  { key: "opportunities", label: "Opportunities", access: "Editable", icon: () => <TargetIcon /> },
];

export function PartnerWorkspace({
  members,
  staffings,
  levels,
  candidates,
  candidateStatuses,
  projects,
  clients,
  opportunities,
  currencies,
  projectTypes,
  projectStatuses,
  memberOpts,
}: {
  members: MemberAdminRecord[];
  staffings: StaffingLite[];
  levels: readonly NetworkLevel[];
  candidates: CandidateRecord[];
  candidateStatuses: readonly CandidateStatus[];
  projects: ProjectRecord[];
  clients: LinkOpt[];
  opportunities: OpportunityRecord[];
  currencies: readonly Currency[];
  projectTypes: readonly ProjectType[];
  projectStatuses: readonly ProjectStatus[];
  memberOpts: LinkOpt[];
}) {
  const [tab, setTab] = useState<TabKey>("members");

  const counts: Record<TabKey, number> = {
    members: members.length,
    candidates: candidates.length,
    projects: projects.length,
    opportunities: opportunities.length,
  };
  const active = TABS.find((t) => t.key === tab)!;

  return (
    <div className="space-y-4">
      <PageHeader title="Partner" subtitle="· the network and the pipeline" className="!mb-0" />

      {/* One tab row; the lock marks the read-only sections. */}
      <div role="tablist" aria-label="Partner sections" className="flex items-center gap-5 border-b border-slate-200">
        {TABS.map((t) => {
          const isActive = t.key === tab;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(t.key)}
              title={t.access === "Editable" ? "You can add and edit here" : "Read-only"}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2 pt-1 text-[13px] font-medium transition-colors ${
                isActive ? "border-brand-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <span className={`[&>svg]:h-[15px] [&>svg]:w-[15px] ${isActive ? "text-brand-600" : "text-slate-400"}`}>{t.icon(isActive)}</span>
              {t.label}
              <span className="text-xs font-normal tabular-nums text-slate-400">{counts[t.key]}</span>
              {t.access === "View only" ? (
                <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-slate-300" aria-label="Read-only">
                  <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
                  <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
                </svg>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Active panel */}
      <div role="tabpanel" aria-label={active.label}>
        {tab === "members" ? (
          <PartnerMembers members={members} staffings={staffings} levels={levels} />
        ) : null}
        {tab === "candidates" ? (
          <CandidatesClient candidates={candidates} statuses={candidateStatuses} />
        ) : null}
        {tab === "projects" ? <PartnerProjects projects={projects} clients={clients} /> : null}
        {tab === "opportunities" ? (
          <OpportunitiesClient
            opportunities={opportunities}
            clients={clients}
            members={memberOpts}
            currencies={currencies}
            projectTypes={projectTypes}
            projectStatuses={projectStatuses}
          />
        ) : null}
      </div>
    </div>
  );
}

const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};
function PeopleIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19c.8-2.8 3-4.2 5.5-4.2s4.7 1.4 5.5 4.2" />
      <path d="M16 7.5a2.6 2.6 0 0 1 0 5M17.5 19c-.3-1.6-1-2.9-2-3.7" />
    </svg>
  );
}
function SparkIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />
    </svg>
  );
}
function FolderIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 7a1 1 0 0 1 1-1h4.5l2 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
    </svg>
  );
}
function TargetIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="1" />
    </svg>
  );
}
