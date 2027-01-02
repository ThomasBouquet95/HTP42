"use client";

import { Fragment, useMemo, useState } from "react";
import { FilterBar, FilterMultiSelect, FilterSelect } from "@/components/filters";
import { SearchInput } from "@/components/search-input";
import { DataTable, PersonCell, Td, Th, Tr } from "@/components/data-table";
import { StatusPill } from "@/components/badge";
import { DownloadChip } from "@/components/download-chip";
import { searchTerms } from "@/lib/member-search";
import { SKILL_LEVEL_FILTER, searchNetworkMember } from "@/lib/network-search";
import { parseSkillRatings, type CatalogSkill } from "@/lib/skills-framework";
import { SkillRatingsSummary } from "@/components/skill-ratings-summary";
import { SkillsEditor } from "@/components/skills-editor";
import { NetworkLevelBadge } from "@/components/network-level-badge";
import { AvailabilityStatusBadge } from "@/components/availability-badge";
import { AvailabilityWeeksStrip } from "@/components/availability-weeks-strip";
import { todayIso } from "@/lib/dates";
import {
  AVAILABILITY_STATUSES,
  MEMBER_ROLES,
  MEMBER_STATUSES,
  type MemberAdminRecord,
  type NetworkLevel,
} from "@/lib/airtable";

type StaffingLite = {
  memberRecordIds: string[];
  status: string;
  projectCode: string;
  projectName: string;
};

// Read-only member directory for the partner workspace — the network at a
// glance, with search + filters, but no edit affordances and no financials.
export function PartnerMembers({
  members,
  confidentialRateIds,
  staffings,
  levels,
  catalog,
}: {
  catalog: CatalogSkill[];
  confidentialRateIds: string[];
  members: MemberAdminRecord[];
  staffings: StaffingLite[];
  levels: readonly NetworkLevel[];
}) {
  const confidentialRate = useMemo(() => new Set(confidentialRateIds), [confidentialRateIds]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [levelFilter, setLevelFilter] = useState<string[]>([]);
  const [availFilter, setAvailFilter] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [skillLevel, setSkillLevel] = useState("All");
  const catalogById = useMemo(() => new Map(catalog.map((s) => [s.id, s])), [catalog]);
  const ratingsByMember = useMemo(
    () => new Map(members.map((m) => [m.id, parseSkillRatings(m.skillRatings)])),
    [members],
  );

  const projectsByMember = useMemo(() => {
    const map = new Map<string, { code: string; name: string }[]>();
    for (const s of staffings) {
      if (s.status === "Completed") continue;
      for (const id of s.memberRecordIds) {
        const list = map.get(id) ?? [];
        if (s.projectCode && !list.some((p) => p.code === s.projectCode)) {
          list.push({ code: s.projectCode, name: s.projectName || s.projectCode });
        }
        map.set(id, list);
      }
    }
    return map;
  }, [staffings]);

  const countryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of members) if (m.country) set.add(m.country);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [members]);
  const [countryFilter, setCountryFilter] = useState<string[]>([]);

  // Search looks at what people do, not only who they are: rated skills of the
  // framework (a higher level ranks higher), skills, title, description,
  // current projects, legal entity. See lib/network-search.
  const { filtered, reasons } = useMemo(() => {
    const terms = searchTerms(search);
    const reasons = new Map<string, { label: string; snippet: string }>();
    const scores = new Map<string, number>();
    const list = members.filter((m) => {
      if (roleFilter.length && !roleFilter.includes(m.role)) return false;
      if (statusFilter.length && !statusFilter.includes(m.status)) return false;
      if (levelFilter.length && !levelFilter.includes(m.networkLevel || "Guest")) return false;
      if (availFilter.length && !availFilter.includes(m.availabilityStatus || "No response")) return false;
      if (countryFilter.length && !countryFilter.includes(m.country)) return false;
      const minLevel = skillLevel === "All" ? 0 : Number(skillLevel);
      if (terms.length === 0 && minLevel === 0) return true;
      const hit = searchNetworkMember(
        m,
        ratingsByMember.get(m.id)?.ratings ?? {},
        ratingsByMember.get(m.id)?.roles ?? [],
        projectsByMember.get(m.id) ?? [],
        terms,
        catalogById,
        minLevel,
      );
      if (!hit) return false;
      scores.set(m.id, hit.score);
      if (hit.reason) reasons.set(m.id, hit.reason);
      return true;
    });
    const byLevel = (a: MemberAdminRecord, b: MemberAdminRecord) =>
      levels.indexOf(b.networkLevel || "Guest") - levels.indexOf(a.networkLevel || "Guest") ||
      (a.fullName || a.memberCode).localeCompare(b.fullName || b.memberCode);
    // Best match first while searching; otherwise highest level first.
    list.sort((a, b) =>
      terms.length ? (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) || byLevel(a, b) : byLevel(a, b),
    );
    return { filtered: list, reasons };
  }, [members, search, roleFilter, statusFilter, levelFilter, availFilter, countryFilter, projectsByMember, levels, skillLevel, ratingsByMember, catalogById]);

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search by skill, expertise, description, name… e.g. biostatistics oncology"
          className="flex-1"
        />
        <span className="text-[11px] text-slate-500 sm:ml-2">{filtered.length} shown</span>
      </div>
      <FilterBar>
        <FilterMultiSelect label="Role" selected={roleFilter} onChange={setRoleFilter} options={MEMBER_ROLES.map((r) => ({ value: r, label: r }))} />
        <FilterMultiSelect label="Status" selected={statusFilter} onChange={setStatusFilter} options={MEMBER_STATUSES.map((s) => ({ value: s, label: s }))} />
        <FilterMultiSelect label="Level" selected={levelFilter} onChange={setLevelFilter} options={levels.map((l) => ({ value: l, label: l }))} />
        <FilterMultiSelect label="Availability" selected={availFilter} onChange={setAvailFilter} options={AVAILABILITY_STATUSES.map((s) => ({ value: s, label: s }))} />
        <FilterMultiSelect label="Country" selected={countryFilter} onChange={setCountryFilter} options={countryOptions.map((c) => ({ value: c, label: c }))} />
        <FilterSelect label="Skill level" value={skillLevel} onChange={setSkillLevel} options={SKILL_LEVEL_FILTER} allLabel="Any skill level" />
      </FilterBar>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
          No members match.
        </div>
      ) : (
        <DataTable minWidth={600}>
          <thead>
            <tr>
              <Th>Member</Th>
              <Th className="hidden xl:table-cell">Role</Th>
              <Th className="hidden md:table-cell">Level</Th>
              <Th>Status</Th>
              <Th className="hidden md:table-cell">Availability</Th>
              <Th className="hidden xl:table-cell">Country</Th>
              <Th className="hidden xl:table-cell">Projects</Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((m) => {
              const open = expanded.has(m.id);
              const projects = projectsByMember.get(m.id) ?? [];
              return (
                <Fragment key={m.id}>
                  <Tr onClick={() => toggle(m.id)} active={open}>
                    <Td className="w-full max-w-0">
                      <span className="flex items-center gap-2">
                        <svg width="12" height="12" viewBox="0 0 20 20" fill="none" aria-hidden className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-90" : ""}`}>
                          <path d="M8 6l4 4-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <PersonCell
                          name={m.fullName || m.memberCode}
                          photoUrl={m.photo?.thumbUrl ?? m.photo?.url}
                          blur
                          secondary={
                            <>
                              <span className="font-mono">{m.memberCode}</span>
                              {m.title ? ` · ${m.title}` : ""}
                              {reasons.get(m.id) ? (
                                <span className="mt-0.5 block truncate text-brand-700">
                                  {reasons.get(m.id)!.label}: <span className="text-slate-600">{reasons.get(m.id)!.snippet}</span>
                                </span>
                              ) : null}
                            </>
                          }
                        />
                      </span>
                    </Td>
                    <Td className="hidden whitespace-nowrap xl:table-cell">{m.role || "—"}</Td>
                    <Td className="hidden md:table-cell"><NetworkLevelBadge level={m.networkLevel || "Guest"} /></Td>
                    <Td>{m.status ? <StatusPill status={m.status} /> : "—"}</Td>
                    <Td className="hidden md:table-cell">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {m.availabilityStatus ? <AvailabilityStatusBadge status={m.availabilityStatus} /> : <span className="text-slate-400">—</span>}
                        {m.availability ? <span className="text-[11px] text-slate-500">{m.availability}</span> : null}
                      </span>
                    </Td>
                    <Td className="hidden whitespace-nowrap xl:table-cell">{m.country || "—"}</Td>
                    <Td className="hidden whitespace-nowrap xl:table-cell">
                      {projects.length > 0 ? (
                        <span className="flex flex-wrap gap-1">
                          {projects.slice(0, 2).map((p) => (
                            <span key={p.code} title={p.name} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">{p.code}</span>
                          ))}
                          {projects.length > 2 ? <span className="text-[11px] text-slate-400">+{projects.length - 2}</span> : null}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </Td>
                  </Tr>
                  {open ? (
                    <tr>
                      <td colSpan={7} className="border-b border-slate-200 bg-slate-50/60 p-0">
                        <div className="w-0 min-w-full px-4 py-3">
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                          {/* Columns hidden on smaller screens are repeated here. */}
                          <Field label="Level" className="md:hidden"><NetworkLevelBadge level={m.networkLevel || "Guest"} /></Field>
                          <Field label="Availability" className="md:hidden">
                            {m.availabilityStatus ? <AvailabilityStatusBadge status={m.availabilityStatus} /> : "—"}
                            {m.availability ? <span className="ml-1.5 text-slate-500">{m.availability}</span> : null}
                          </Field>
                          {m.availabilitySelfReported && m.availabilityWeeks ? (
                            <Field label="Coming weeks" className="col-span-2 sm:col-span-3">
                              <AvailabilityWeeksStrip json={m.availabilityWeeks} today={todayIso()} />
                            </Field>
                          ) : null}
                          <Field label="Role" className="xl:hidden">{m.role || "—"}</Field>
                          <Field label="Country" className="xl:hidden">{m.country || "—"}</Field>
                          <Field label="Email" blur>{m.email || "—"}</Field>
                          <Field label="Phone" blur>{m.phone || "—"}</Field>
                          <Field label="Legal entity" blur>{m.legalEntity || "—"}</Field>
                          <Field label="Rate" blur={!confidentialRate.has(m.id)}>
                            {confidentialRate.has(m.id) ? (
                              <span className="text-slate-500">Confidential</span>
                            ) : m.dailyRate != null ? (
                              `${m.dailyRate.toLocaleString("en-US")} ${m.currency || ""}/day`.trim()
                            ) : (
                              "—"
                            )}
                          </Field>
                          <Field label="Last availability check">{m.lastAvailabilityCheck || "—"}</Field>
                          <Field label="Availability note" className="sm:col-span-2">{m.availabilityComment || "—"}</Field>
                        </dl>
                        <div className="mt-2 border-t border-slate-200 pt-2">
                          <div className="mb-1 text-[11px] uppercase tracking-wide text-slate-400">Skills framework</div>
                          <SkillRatingsSummary json={m.skillRatings} catalogById={catalogById} />
                        </div>
                        <div className="mt-2 border-t border-slate-200 pt-2">
                          <div className="mb-1 text-[11px] uppercase tracking-wide text-slate-400">Other skills</div>
                          <SkillsEditor memberId={m.id} initial={m.skills} />
                        </div>
                        {m.introduction ? (
                          <p className="mt-2 max-w-3xl whitespace-pre-line border-t border-slate-200 pt-2 text-xs leading-relaxed text-slate-600 demo-blur">{m.introduction}</p>
                        ) : null}
                        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2">
                          <span className="text-[11px] uppercase tracking-wide text-slate-400">Documents</span>
                          <DownloadChip url={m.cv?.url} title="Open CV" emptyTitle="No CV" />
                          <DownloadChip url={m.onePager?.url} title="Open one-pager" emptyTitle="No one-pager" />
                        </div>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}

function Field({ label, children, blur, className = "" }: { label: string; children: React.ReactNode; blur?: boolean; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-[11px] uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`text-slate-700 ${blur ? "demo-blur" : ""}`}>{children}</dd>
    </div>
  );
}

