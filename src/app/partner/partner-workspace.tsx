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
    <div className="space-y-5">
      {/* Hero header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wide text-brand-700">
            Partner workspace
          </div>
          <h1 className="mt-0.5 text-2xl font-semibold text-slate-900">Partner</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            The network and pipeline at a glance. Candidates and opportunities are yours to edit;
            members and projects are read-only.
          </p>
        </div>
      </div>

      {/* Tab bar — modern card-style with icon, count and access chip. */}
      <div
        role="tablist"
        aria-label="Partner workspace sections"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {TABS.map((t) => {
          const isActive = t.key === tab;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(t.key)}
              className={`group flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-all ${
                isActive
                  ? "border-brand-300 bg-white shadow-sm ring-1 ring-brand-200"
                  : "border-slate-200 bg-white/60 hover:border-slate-300 hover:bg-white"
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                  isActive ? "bg-brand-50 text-brand-600" : "bg-slate-100 text-slate-500 group-hover:text-slate-700"
                }`}
              >
                {t.icon(isActive)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-1.5">
                  <span className={`truncate text-sm font-semibold ${isActive ? "text-slate-900" : "text-slate-700"}`}>
                    {t.label}
                  </span>
                  <span className="text-xs font-medium tabular-nums text-slate-400">{counts[t.key]}</span>
                </span>
                <span
                  className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-1.5 py-px text-[10px] font-medium ${
                    t.access === "Editable"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {t.access}
                </span>
              </span>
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
