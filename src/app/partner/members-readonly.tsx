"use client";

import { useMemo, useState } from "react";
import { FilterBar, FilterMultiSelect } from "@/components/filters";
import { SearchInput } from "@/components/search-input";
import { StatusPill } from "@/components/badge";
import { DownloadChip } from "@/components/download-chip";
import { NetworkLevelBadge } from "@/components/network-level-badge";
import { AvailabilityStatusBadge } from "@/components/availability-badge";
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
  staffings,
  levels,
}: {
  members: MemberAdminRecord[];
  staffings: StaffingLite[];
  levels: readonly NetworkLevel[];
}) {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [levelFilter, setLevelFilter] = useState<string[]>([]);
  const [availFilter, setAvailFilter] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members
      .filter((m) => {
        if (roleFilter.length && !roleFilter.includes(m.role)) return false;
        if (statusFilter.length && !statusFilter.includes(m.status)) return false;
        if (levelFilter.length && !levelFilter.includes(m.networkLevel || "Guest")) return false;
        if (availFilter.length && !availFilter.includes(m.availabilityStatus || "No response")) return false;
        if (countryFilter.length && !countryFilter.includes(m.country)) return false;
        if (!q) return true;
        return [m.memberCode, m.fullName, m.email, m.role, m.networkLevel, m.title, m.country, m.availability]
          .some((v) => v && v.toLowerCase().includes(q));
      })
      .sort((a, b) => (a.fullName || a.memberCode).localeCompare(b.fullName || b.memberCode));
  }, [members, search, roleFilter, statusFilter, levelFilter, availFilter, countryFilter]);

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
          placeholder="Search by name, code, email, country…"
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
      </FilterBar>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
          No members match.
        </div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((m) => {
            const open = expanded.has(m.id);
            const projects = projectsByMember.get(m.id) ?? [];
            return (
              <li key={m.id} className="overflow-hidden rounded-lg border border-slate-200 bg-white transition-shadow hover:shadow-sm">
                <button
                  type="button"
                  onClick={() => toggle(m.id)}
                  aria-expanded={open}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-slate-50"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-600">
                    {m.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.photo.url} alt="" loading="lazy" className="h-full w-full object-cover demo-blur" />
                    ) : (
                      initials(m.fullName || m.memberCode)
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900 demo-blur">{m.fullName || m.memberCode}</span>
                      {m.status ? <StatusPill status={m.status} /> : null}
                      <NetworkLevelBadge level={m.networkLevel || "Guest"} />
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                      <span className="font-mono">{m.memberCode}</span>
                      {m.role ? ` · ${m.role}` : ""}
                      {m.title ? ` · ${m.title}` : ""}
                    </span>
                    {m.availabilityStatus || m.availability ? (
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        {m.availabilityStatus ? <AvailabilityStatusBadge status={m.availabilityStatus} /> : null}
                        {m.availability ? (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{m.availability}</span>
                        ) : null}
                      </span>
                    ) : null}
                  </span>
                  {projects.length > 0 ? (
                    <span className="hidden shrink-0 items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-200 sm:inline-flex">
                      {projects.length} project{projects.length === 1 ? "" : "s"}
                    </span>
                  ) : null}
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}>
                    <path d="M6 8l4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                {open ? (
                  <div className="htp-expand-in border-t border-slate-100 bg-slate-50/50 px-3 py-3">
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                      <Field label="Email" blur>{m.email || "—"}</Field>
                      <Field label="Phone" blur>{m.phone || "—"}</Field>
                      <Field label="Country">{m.country || "—"}</Field>
                      <Field label="Legal entity" blur>{m.legalEntity || "—"}</Field>
                      <Field label="Last availability check">{m.lastAvailabilityCheck || "—"}</Field>
                      <Field label="Availability note" className="sm:col-span-3">{m.availabilityComment || "—"}</Field>
                    </dl>
                    {m.introduction ? (
                      <p className="mt-2 whitespace-pre-line border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-600 demo-blur">{m.introduction}</p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                      <span className="text-[10px] uppercase tracking-wide text-slate-400">Documents</span>
                      <DownloadChip url={m.cv?.url} title="Open CV" emptyTitle="No CV" />
                      <DownloadChip url={m.onePager?.url} title="Open one-pager" emptyTitle="No one-pager" />
                    </div>
                    {projects.length > 0 ? (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                        <span className="text-[10px] uppercase tracking-wide text-slate-400">Current projects</span>
                        {projects.map((p) => (
                          <span key={p.code} title={p.name} className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">
                            <span className="font-mono">{p.code}</span>
                            <span className="ml-1 max-w-[10rem] truncate text-emerald-600/80">{p.name}</span>
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Field({ label, children, blur, className = "" }: { label: string; children: React.ReactNode; blur?: boolean; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-[10px] uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`text-slate-700 ${blur ? "demo-blur" : ""}`}>{children}</dd>
    </div>
  );
}

function initials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return `${parts[0][0] ?? ""}${parts.length > 1 ? parts[parts.length - 1][0] : ""}`.toUpperCase();
}
