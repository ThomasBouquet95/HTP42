"use client";

import { useMemo, useState } from "react";
import { NetworkLevelBadge } from "@/components/network-level-badge";
import { PageHeader } from "@/components/page-header";
import { WEEK_LABEL, WEEK_STATES, groupByMonth, weekLabel, type WeekState } from "@/lib/availability-weeks";
import { formatHumanDate } from "@/lib/dates";
import type { NetworkLevel } from "@/lib/airtable";

export type AvailabilityRow = {
  id: string;
  name: string;
  code: string;
  level: string;
  title: string;
  note: string;
  // Date the member last confirmed their weeks, or "" when the weeks shown are
  // only what their projects suggest.
  confirmedOn: string;
  weeks: { monday: string; value: WeekState; changed: boolean }[];
};

const CELL: Record<WeekState, string> = {
  A: "border-emerald-300 bg-emerald-50 text-emerald-900",
  P: "border-amber-300 bg-amber-50 text-amber-900",
  N: "border-rose-300 bg-rose-50 text-rose-900",
};
const DOT: Record<WeekState, string> = { A: "bg-emerald-500", P: "bg-amber-500", N: "bg-rose-500" };

type Filter = "all" | "confirmed" | "free";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "free", label: "Free in the next 4 weeks" },
  { value: "confirmed", label: "Confirmed by the member" },
];

export function AvailabilitiesClient({ rows }: { rows: AvailabilityRow[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const months = useMemo(() => groupByMonth(rows[0]?.weeks ?? []), [rows]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (q && ![r.name, r.code, r.title, r.note].some((v) => v.toLowerCase().includes(q))) return false;
      if (filter === "confirmed") return !!r.confirmedOn;
      if (filter === "free") return r.weeks.slice(0, 4).some((w) => w.value !== "N");
      return true;
    });
  }, [rows, query, filter]);
  const confirmedCount = rows.filter((r) => r.confirmedOn).length;

  return (
    <>
      <PageHeader title="Availabilities" subtitle={`· ${rows.length} active members · ${confirmedCount} confirmed`} />
      <p className="-mt-2 mb-4 max-w-3xl text-xs text-slate-500">
        The coming six months, week by week. Each week comes from the member&apos;s staffings; weeks the member changed on
        their home page carry a dot. Members who have not confirmed yet show their projects only.
      </p>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search a member"
          aria-label="Search a member"
          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 sm:w-56"
        />
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              filter === f.value
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
            }`}
          >
            {f.label}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-3 text-[11px] text-slate-500">
          {WEEK_STATES.map((s) => (
            <span key={s} className="inline-flex items-center gap-1">
              <span className={`h-1.5 w-1.5 rounded-full ${DOT[s]}`} aria-hidden />
              {WEEK_LABEL[s]}
            </span>
          ))}
        </span>
      </div>

      {shown.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-xs text-slate-500">
          No member matches.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 border-b border-slate-200 bg-slate-50 px-4 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Member
                </th>
                {months.map((g) => (
                  <th
                    key={g.key}
                    colSpan={g.weeks.length}
                    className="border-b border-l border-slate-200 bg-slate-50 px-1 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-slate-500"
                  >
                    {g.label}
                  </th>
                ))}
                <th className="border-b border-l border-slate-200 bg-slate-50 px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Details
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="group">
                  <td className="sticky left-0 z-10 max-w-[14rem] border-b border-slate-100 bg-white px-4 py-2 group-hover:bg-slate-50">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium text-slate-900">{r.name}</span>
                      <NetworkLevelBadge level={r.level as NetworkLevel} />
                    </div>
                    <div className={`mt-0.5 truncate text-[11px] ${r.confirmedOn ? "text-slate-500" : "text-amber-700"}`}>
                      {r.confirmedOn ? `Confirmed ${formatHumanDate(r.confirmedOn)}` : "Not confirmed, from projects"}
                    </div>
                  </td>
                  {r.weeks.map((w, i) => (
                    <td
                      key={w.monday}
                      className={`border-b border-slate-100 px-0.5 py-2 group-hover:bg-slate-50 ${
                        i === 0 || w.monday.slice(0, 7) !== r.weeks[i - 1].monday.slice(0, 7) ? "border-l border-l-slate-200 pl-1" : ""
                      }`}
                    >
                      <span
                        title={`Week of ${weekLabel(w.monday)}: ${WEEK_LABEL[w.value]}${w.changed ? " (set by the member)" : ""}`}
                        className={`relative flex h-6 w-6 items-center justify-center rounded border text-[11px] font-semibold tabular-nums leading-none ${CELL[w.value]}`}
                      >
                        {Number(w.monday.slice(8))}
                        {w.changed ? <span className="absolute right-0.5 top-0.5 h-1 w-1 rounded-full bg-slate-600" aria-hidden /> : null}
                      </span>
                    </td>
                  ))}
                  <td className="min-w-[10rem] max-w-[18rem] border-b border-l border-slate-100 px-3 py-2 text-slate-600 group-hover:bg-slate-50">
                    <span className="line-clamp-2 break-words">{r.note || <span className="text-slate-300">—</span>}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
