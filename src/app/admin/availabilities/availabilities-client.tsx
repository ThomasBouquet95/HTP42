"use client";

import { useMemo, useState, type ReactNode } from "react";
import { NetworkLevelBadge } from "@/components/network-level-badge";
import { PageHeader } from "@/components/page-header";
import { WEEK_LABEL, WEEK_STATES, groupByMonth, weekLabel, type WeekState } from "@/lib/availability-weeks";
import { formatHumanDate } from "@/lib/dates";
import type { NetworkLevel } from "@/lib/airtable";

export type AvailabilityRow = {
  id: string;
  name: string;
  code: string;
  level: NetworkLevel;
  title: string;
  note: string;
  // Date the member last confirmed their weeks, or "" when the weeks shown are
  // only what their projects suggest.
  confirmedOn: string;
  weeks: { monday: string; value: WeekState; changed: boolean }[];
};

// Drawn as solid bars rather than numbered squares, so a year of weeks reads at
// a glance: the free stretches are the ones that stand out.
const BAR: Record<WeekState, string> = { A: "bg-emerald-400", P: "bg-amber-300", N: "bg-rose-300" };

type Run = { start: number; span: number; value: WeekState; from: string; to: string };

// Neighbouring weeks in the same state, joined into one bar.
function runsOf(weeks: AvailabilityRow["weeks"]): Run[] {
  const out: Run[] = [];
  weeks.forEach((w, i) => {
    const last = out[out.length - 1];
    if (last && last.value === w.value) {
      last.span += 1;
      last.to = w.monday;
    } else {
      out.push({ start: i, span: 1, value: w.value, from: w.monday, to: w.monday });
    }
  });
  return out;
}

type Filter = "all" | "confirmed";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "confirmed", label: "Confirmed by the member" },
];

const NAME_COL = "sticky left-0 z-10 w-40 shrink-0 border-r border-slate-200 px-3 sm:w-56 sm:px-4";

export function AvailabilitiesClient({ rows }: { rows: AvailabilityRow[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const weeks = useMemo(() => rows[0]?.weeks ?? [], [rows]);
  const months = useMemo(() => groupByMonth(weeks), [weeks]);
  // Rows arrive ranked by grade; this only cuts them into one block per grade.
  const grades = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: { level: NetworkLevel; rows: AvailabilityRow[] }[] = [];
    for (const r of rows) {
      if (q && ![r.name, r.code, r.title, r.note].some((v) => v.toLowerCase().includes(q))) continue;
      if (filter === "confirmed" && !r.confirmedOn) continue;
      const last = out[out.length - 1];
      if (last?.level === r.level) last.rows.push(r);
      else out.push({ level: r.level, rows: [r] });
    }
    return out;
  }, [rows, query, filter]);
  const confirmedCount = rows.filter((r) => r.confirmedOn).length;
  const columns = { gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` };

  // The month boundaries, behind every row.
  const monthLines = (
    <div className="pointer-events-none absolute inset-0 grid" style={columns} aria-hidden>
      {months.map((g, i) => (
        <span key={g.key} style={{ gridColumn: `span ${g.weeks.length}` }} className={i ? "border-l border-slate-200" : ""} />
      ))}
    </div>
  );

  return (
    <>
      <PageHeader title="Availabilities" subtitle={`· ${rows.length} active members · ${confirmedCount} confirmed`} />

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
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 sm:ml-auto">
          {WEEK_STATES.map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-4 rounded-sm ${BAR[s]}`} aria-hidden />
              {WEEK_LABEL[s]}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-700" aria-hidden />
            Set by the member
          </span>
        </span>
      </div>

      {grades.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-xs text-slate-500">
          No member matches.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <div className="min-w-[60rem]">
            <div className="flex border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
              <div className={`${NAME_COL} flex items-end bg-slate-50 py-1.5 font-medium uppercase tracking-wide`}>Member</div>
              <div className="relative flex-1 py-1.5">
                {monthLines}
                <div className="grid" style={columns}>
                  {months.map((g, i) => (
                    <span
                      key={g.key}
                      style={{ gridColumn: `span ${g.weeks.length}` }}
                      className="whitespace-nowrap pl-1.5 font-semibold text-slate-700"
                    >
                      {/* A month down to its last week has no room for a name, and one
                          down to two has none for its year. */}
                      {g.weeks.length > 1 ? g.label : <span className="sr-only">{g.label}</span>}
                      {(i === 0 || g.label === "Jan") && g.weeks.length > 2 ? (
                        <span className="ml-1 font-normal text-slate-500">{g.year}</span>
                      ) : null}
                    </span>
                  ))}
                </div>
                <div className="mt-0.5 grid" style={columns} aria-hidden>
                  {weeks.map((w) => (
                    <span key={w.monday} className="text-center tabular-nums">
                      {Number(w.monday.slice(8))}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {grades.map((g) => (
              <section key={g.level} aria-label={`${g.level} members`}>
                <div className="flex border-b border-slate-200 bg-slate-50/70">
                  <div className="sticky left-0 flex items-center gap-2 px-3 py-1.5 sm:px-4">
                    <NetworkLevelBadge level={g.level} />
                    <span className="text-[11px] tabular-nums text-slate-500">
                      {g.rows.length} {g.rows.length === 1 ? "member" : "members"}
                    </span>
                  </div>
                </div>
                {g.rows.map((r) => (
                  <MemberRow key={r.id} row={r} columns={columns} monthLines={monthLines} />
                ))}
              </section>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function MemberRow({
  row,
  columns,
  monthLines,
}: {
  row: AvailabilityRow;
  columns: { gridTemplateColumns: string };
  monthLines: ReactNode;
}) {
  const runs = runsOf(row.weeks);
  const span = (r: Run) => (r.span === 1 ? `week of ${weekLabel(r.from)}` : `weeks of ${weekLabel(r.from)} to ${weekLabel(r.to)}`);
  return (
    <div className="group flex border-b border-slate-100 last:border-b-0">
      <div className={`${NAME_COL} bg-white py-2 group-hover:bg-slate-50`}>
        <div className="truncate text-xs font-medium text-slate-900" title={row.name}>
          {row.name}
        </div>
        <div className={`truncate text-[11px] ${row.confirmedOn ? "text-slate-500" : "text-amber-700"}`}>
          {row.confirmedOn ? `Confirmed ${formatHumanDate(row.confirmedOn)}` : "Not confirmed"}
        </div>
      </div>
      <div className="relative flex min-w-0 flex-1 flex-col justify-center gap-1 py-2 group-hover:bg-slate-50">
        {monthLines}
        <p className="sr-only">{runs.map((r) => `${WEEK_LABEL[r.value]}, ${span(r)}`).join(". ")}</p>
        <div className="relative" aria-hidden>
          <div className="grid" style={columns}>
            {runs.map((r) => (
              <span
                key={r.from}
                style={{ gridColumn: `${r.start + 1} / span ${r.span}` }}
                className={`mx-px h-5 rounded ${BAR[r.value]}`}
              />
            ))}
          </div>
          {/* One hover target per week, over the bars. */}
          <div className="absolute inset-0 grid" style={columns}>
            {row.weeks.map((w) => (
              <span
                key={w.monday}
                title={`Week of ${weekLabel(w.monday)}: ${WEEK_LABEL[w.value]}${w.changed ? " (set by the member)" : ""}`}
                className="flex items-center justify-center rounded hover:bg-slate-900/10"
              >
                {w.changed ? <span className="h-1.5 w-1.5 rounded-full bg-slate-700" /> : null}
              </span>
            ))}
          </div>
        </div>
        {row.note ? (
          <p className="relative ml-1 w-fit max-w-full truncate bg-white px-0.5 text-[11px] text-slate-600 group-hover:bg-slate-50" title={row.note}>
            {row.note}
          </p>
        ) : null}
      </div>
    </div>
  );
}
