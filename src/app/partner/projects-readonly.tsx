"use client";

import { Fragment, useMemo, useState } from "react";
import { FilterBar, FilterMultiSelect } from "@/components/filters";
import { SearchInput } from "@/components/search-input";
import { DataTable, PersonCell, Td, Th, Tr } from "@/components/data-table";
import { PROJECT_STATUSES, PROJECT_TYPES, type ProjectRecord } from "@/lib/airtable";

type LinkOpt = { id: string; code: string; name: string };

// One person staffed on a project, as partners may see it (no rates or days).
export type ProjectTeamEntry = {
  projectCode: string;
  memberId: string;
  name: string;
  photoUrl: string | null;
  role: string;
  lead: boolean;
  status: string;
  startDate: string | null;
  endDate: string | null;
};

const STATUS_STYLE: Record<string, string> = {
  "Not Started": "bg-slate-100 text-slate-600",
  Scoping: "bg-indigo-50 text-indigo-700",
  "In Progress": "bg-amber-50 text-amber-800",
  "On Hold": "bg-rose-50 text-rose-700",
  Completed: "bg-emerald-50 text-emerald-700",
  Cancelled: "bg-slate-100 text-slate-400",
};

function money(amount: number | null, currency: string): string {
  if (amount == null) return "—";
  return `${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })} ${currency || ""}`.trim();
}
function dateRange(start: string | null, end: string | null): string {
  if (!start && !end) return "—";
  return `${start || "…"} → ${end || "…"}`;
}

// Read-only projects list for the partner workspace.
export function PartnerProjects({
  projects,
  clients,
  team,
}: {
  projects: ProjectRecord[];
  clients: LinkOpt[];
  team: ProjectTeamEntry[];
}) {
  // Team per project: leads first, then people still on the project, then by name.
  const teamByProject = useMemo(() => {
    const map = new Map<string, ProjectTeamEntry[]>();
    for (const t of team) {
      if (!t.projectCode) continue;
      const list = map.get(t.projectCode) ?? [];
      list.push(t);
      map.set(t.projectCode, list);
    }
    const done = (s: string) => (s === "Completed" ? 1 : 0);
    for (const list of map.values()) {
      list.sort(
        (a, b) => Number(b.lead) - Number(a.lead) || done(a.status) - done(b.status) || a.name.localeCompare(b.name),
      );
    }
    return map;
  }, [team]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const clientNameById = useMemo(() => new Map(clients.map((c) => [c.id, c.name || c.code])), [clients]);
  const clientOf = (p: ProjectRecord) =>
    (p.clientRecordIds[0] && clientNameById.get(p.clientRecordIds[0])) || p.clientCodes[0] || "—";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (statusFilter.length && !statusFilter.includes(p.status)) return false;
        if (typeFilter.length && !typeFilter.includes(p.type)) return false;
        if (!q) return true;
        const people = (teamByProject.get(p.projectCode) ?? []).map((t) => t.name);
        return [p.projectCode, p.projectName, clientOf(p), p.type, ...people]
          .some((v) => v && v.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        // Active first (In Progress/Scoping), then by code desc (newest-ish).
        const rank = (s: string) => (s === "In Progress" || s === "Scoping" ? 0 : s === "Completed" || s === "Cancelled" ? 2 : 1);
        const r = rank(a.status) - rank(b.status);
        if (r !== 0) return r;
        return b.projectCode.localeCompare(a.projectCode);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, search, statusFilter, typeFilter, clientNameById, teamByProject]);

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
        <SearchInput value={search} onChange={setSearch} placeholder="Search by code, name, client, team member…" className="flex-1" />
        <span className="text-[11px] text-slate-500 sm:ml-2">{filtered.length} shown</span>
      </div>
      <FilterBar>
        <FilterMultiSelect label="Status" selected={statusFilter} onChange={setStatusFilter} options={PROJECT_STATUSES.map((s) => ({ value: s, label: s }))} />
        <FilterMultiSelect label="Type" selected={typeFilter} onChange={setTypeFilter} options={PROJECT_TYPES.map((t) => ({ value: t, label: t }))} />
      </FilterBar>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">No projects match.</div>
      ) : (
        <DataTable minWidth={560}>
          <thead>
            <tr>
              <Th className="hidden sm:table-cell">Code</Th>
              <Th>Project</Th>
              <Th className="hidden md:table-cell">Client</Th>
              <Th className="hidden xl:table-cell">Type</Th>
              <Th>Status</Th>
              <Th className="hidden xl:table-cell">Dates</Th>
              <Th align="right" className="hidden md:table-cell">Contract</Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => {
              const open = expanded.has(p.id);
              return (
                <Fragment key={p.id}>
                  <Tr onClick={() => toggle(p.id)} active={open}>
                    <Td className="hidden whitespace-nowrap sm:table-cell">
                      <span className="flex items-center gap-2">
                        <svg width="12" height="12" viewBox="0 0 20 20" fill="none" aria-hidden className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-90" : ""}`}>
                          <path d="M8 6l4 4-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span className="font-mono text-xs text-slate-600">{p.projectCode}</span>
                      </span>
                    </Td>
                    <Td className="w-full max-w-0">
                      <span className="block truncate font-medium text-slate-900">{p.projectName || "—"}</span>
                      <span className="block font-mono text-[11px] text-slate-500 sm:hidden">{p.projectCode}</span>
                    </Td>
                    <Td className="hidden md:table-cell"><span className="block max-w-[11rem] truncate" title={clientOf(p)}>{clientOf(p)}</span></Td>
                    <Td className="hidden whitespace-nowrap xl:table-cell">{p.type || "—"}</Td>
                    <Td>
                      {p.status ? (
                        <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLE[p.status] ?? "bg-slate-100 text-slate-600"}`}>{p.status}</span>
                      ) : (
                        "—"
                      )}
                    </Td>
                    <Td className="hidden whitespace-nowrap tabular-nums text-slate-600 xl:table-cell">{dateRange(p.startDate, p.endDate)}</Td>
                    <Td align="right" className="hidden whitespace-nowrap tabular-nums md:table-cell">{money(p.totalAmount, p.currency)}</Td>
                  </Tr>
                  {open ? (
                    <tr>
                      <td colSpan={7} className="border-b border-slate-200 bg-slate-50/60 p-0">
                        <div className="w-0 min-w-full px-4 py-3">
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                          <Field label="Client" className="md:hidden">{clientOf(p)}</Field>
                          <Field label="Contract" className="md:hidden">{money(p.totalAmount, p.currency)}</Field>
                          <Field label="Type" className="xl:hidden">{p.type || "—"}</Field>
                          <Field label="Dates" className="xl:hidden">{dateRange(p.startDate, p.endDate)}</Field>
                          {p.purchaseOrder ? <Field label="Purchase order">{p.purchaseOrder}</Field> : null}
                        </dl>
                        <TeamList team={teamByProject.get(p.projectCode) ?? []} />
                        {p.objective ? (
                          <p className="mt-2 max-w-3xl whitespace-pre-line border-t border-slate-200 pt-2 text-xs leading-relaxed text-slate-600">{p.objective}</p>
                        ) : null}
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

function TeamList({ team }: { team: ProjectTeamEntry[] }) {
  return (
    <div className="mt-1">
      <div className="text-[11px] uppercase tracking-wide text-slate-400">
        Team{team.length ? ` · ${team.length}` : ""}
      </div>
      {team.length === 0 ? (
        <p className="mt-1 text-xs text-slate-400">Nobody is staffed on this project yet.</p>
      ) : (
        <ul className="mt-1.5 grid gap-x-6 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
          {team.map((t, i) => (
            <li key={`${t.memberId}-${i}`} className={`flex min-w-0 items-center gap-2 ${t.status === "Completed" ? "opacity-60" : ""}`}>
              <span className="min-w-0 flex-1">
                <PersonCell
                  name={t.name}
                  photoUrl={t.photoUrl}
                  secondary={[t.role, t.status === "Completed" ? "Completed" : t.status === "Not Started" ? "Not started" : "", dateRange(t.startDate, t.endDate)]
                    .filter((v) => v && v !== "—")
                    .join(" · ")}
                />
              </span>
              {t.lead ? (
                <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700">Lead</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-[11px] uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="text-slate-700">{children}</dd>
    </div>
  );
}
