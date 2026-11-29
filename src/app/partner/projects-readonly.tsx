"use client";

import { useMemo, useState } from "react";
import { FilterBar, FilterMultiSelect } from "@/components/filters";
import { SearchInput } from "@/components/search-input";
import { PROJECT_STATUSES, PROJECT_TYPES, type ProjectRecord } from "@/lib/airtable";

type LinkOpt = { id: string; code: string; name: string };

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
}: {
  projects: ProjectRecord[];
  clients: LinkOpt[];
}) {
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
        return [p.projectCode, p.projectName, clientOf(p), p.type, ...p.projectLeaderCodes]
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
  }, [projects, search, statusFilter, typeFilter, clientNameById]);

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
        <SearchInput value={search} onChange={setSearch} placeholder="Search by code, name, client, lead…" className="flex-1" />
        <span className="text-[11px] text-slate-500 sm:ml-2">{filtered.length} shown</span>
      </div>
      <FilterBar>
        <FilterMultiSelect label="Status" selected={statusFilter} onChange={setStatusFilter} options={PROJECT_STATUSES.map((s) => ({ value: s, label: s }))} />
        <FilterMultiSelect label="Type" selected={typeFilter} onChange={setTypeFilter} options={PROJECT_TYPES.map((t) => ({ value: t, label: t }))} />
      </FilterBar>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">No projects match.</div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((p) => {
            const open = expanded.has(p.id);
            return (
              <li key={p.id} className="overflow-hidden rounded-lg border border-slate-200 bg-white transition-shadow hover:shadow-sm">
                <button type="button" onClick={() => toggle(p.id)} aria-expanded={open} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-500">{p.projectCode}</span>
                      <span className="truncate text-sm font-semibold text-slate-900">{p.projectName || "—"}</span>
                      {p.status ? (
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLE[p.status] ?? "bg-slate-100 text-slate-600"}`}>
                          {p.status}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                      {clientOf(p)}
                      {p.type ? ` · ${p.type}` : ""}
                      {p.startDate || p.endDate ? ` · ${dateRange(p.startDate, p.endDate)}` : ""}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-right sm:block">
                    <span className="block text-[10px] uppercase tracking-wide text-slate-400">Contract</span>
                    <span className="text-xs font-semibold tabular-nums text-slate-700">{money(p.totalAmount, p.currency)}</span>
                  </span>
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}>
                    <path d="M6 8l4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                {open ? (
                  <div className="htp-expand-in border-t border-slate-100 bg-slate-50/50 px-3 py-3">
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                      <Field label="Client">{clientOf(p)}</Field>
                      <Field label="Type">{p.type || "—"}</Field>
                      <Field label="Status">{p.status || "—"}</Field>
                      <Field label="Dates">{dateRange(p.startDate, p.endDate)}</Field>
                      <Field label="Contract value">{money(p.totalAmount, p.currency)}</Field>
                      <Field label="Leads">{p.projectLeaderCodes.length ? p.projectLeaderCodes.join(", ") : "—"}</Field>
                    </dl>
                    {p.objective ? (
                      <p className="mt-2 whitespace-pre-line border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-600">{p.objective}</p>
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="text-slate-700">{children}</dd>
    </div>
  );
}
