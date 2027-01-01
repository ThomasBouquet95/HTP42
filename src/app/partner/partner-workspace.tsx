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
import { DataTable, Td, Th, Tr } from "@/components/data-table";
import { REFERRAL_LABELS, SHARE_LABELS } from "@/lib/retribution-model";
import type { PersonalLine } from "@/lib/retribution-server";
import { PartnerMembers } from "./members-readonly";
import type { CatalogSkill } from "@/lib/skills-framework";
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
  catalog,
  staffings,
  levels,
  candidates,
  candidateStatuses,
}: {
  confidentialRateIds: string[];
  catalog: CatalogSkill[];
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
        <PartnerMembers members={members} confidentialRateIds={confidentialRateIds} staffings={staffings} levels={levels} catalog={catalog} />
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
          canConvert={false}
        />
      )}
    </div>
  );
}

// Finance: the signed-in partner's own retribution. Only their amounts are
// sent to the page: no other partner's share, expert cost or HTP42 fee.
export function PartnerFinance({ lines }: { lines: PersonalLine[] }) {
  const eur = (n: number) => `€${Math.round(n).toLocaleString("en-US")}`;
  const projected = lines.reduce((s, l) => s + l.projected, 0);
  const earned = lines.reduce((s, l) => s + l.earned, 0);
  const roleName = (share: string, kind: PersonalLine["kind"]) =>
    kind === "referral"
      ? REFERRAL_LABELS[share as keyof typeof REFERRAL_LABELS] ?? share
      : SHARE_LABELS[share as keyof typeof SHARE_LABELS] ?? share;
  return (
    <div className="space-y-4">
      <PageHeader title="Finance" subtitle="· your retribution" className="!mb-0" />
      <div className="grid divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {[
          ["Projected", eur(projected), "Over the full length of your projects"],
          ["Earned to date", eur(earned), "On approved timesheet days and referral fees received"],
          ["Still to earn", eur(Math.max(0, projected - earned)), `${lines.length} project${lines.length === 1 ? "" : "s"} and referrals`],
        ].map(([label, value, sub]) => (
          <div key={label} className="px-4 py-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums tracking-tight text-slate-900">{value}</div>
            <div className="text-[11px] text-slate-500">{sub}</div>
          </div>
        ))}
      </div>
      {lines.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-700">No retribution yet</p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
            Projects and referrals where you have a share will appear here once their retribution is set up.
          </p>
        </div>
      ) : (
        <DataTable minWidth={560}>
          <thead>
            <tr>
              <Th>Project</Th>
              <Th className="hidden md:table-cell">Client</Th>
              <Th>Your role</Th>
              <Th align="right">Projected</Th>
              <Th align="right">Earned to date</Th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <Tr key={`${l.kind}-${l.id}`}>
                <Td className="w-full max-w-0">
                  <span className="block truncate font-medium text-slate-900">{l.name || l.code}</span>
                  <span className="block truncate text-[11px] text-slate-500">
                    {[l.kind === "project" ? l.code : "Referral agreement", l.kind === "project" ? l.type : "", l.status].filter(Boolean).join(" · ")}
                  </span>
                </Td>
                <Td className="hidden md:table-cell"><span className="block max-w-[10rem] truncate">{l.client || "—"}</span></Td>
                <Td>
                  {l.roles.map((r) => (
                    <span key={r.share} className="block whitespace-nowrap">
                      {roleName(r.share, l.kind)}
                      {l.roles.length > 1 ? <span className="ml-1.5 tabular-nums text-slate-400">{eur(r.projected)}</span> : null}
                    </span>
                  ))}
                </Td>
                <Td align="right" className="whitespace-nowrap tabular-nums">{eur(l.projected)}</Td>
                <Td align="right" className="whitespace-nowrap tabular-nums text-slate-500">{eur(l.earned)}</Td>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <p className="text-[11px] leading-relaxed text-slate-500">
        Amounts are in EUR and follow the 2027 incentive model. Projected uses the days allocated on each project; earned uses
        the days on approved timesheets. The sourcing share of an expert runs for 12 months from their first engagement.
      </p>
    </div>
  );
}
