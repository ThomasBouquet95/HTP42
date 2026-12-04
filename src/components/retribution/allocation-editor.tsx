"use client";

import { allocationError, MAX_PEOPLE_PER_SHARE, type Allocation } from "@/lib/retribution-model";

export type PersonOpt = { id: string; code: string; name: string; role: string };

// EUR, whole euros, with a proper minus sign in front of the symbol.
export const eur = (n: number) => {
  const r = Math.round(n);
  return `${r < 0 ? "−" : ""}€${Math.abs(r).toLocaleString("en-US")}`;
};

const inputCls =
  "h-7 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900 hover:border-slate-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

// Who gets a share. One person at 100% by default; up to three, with the
// percentages adding to 100. `amount` (EUR) shows what each line is worth.
export function AllocationEditor({
  value,
  onChange,
  people,
  amount,
  emptyHint = "Nobody assigned yet.",
}: {
  value: Allocation[];
  onChange: (next: Allocation[]) => void;
  people: PersonOpt[];
  amount?: number;
  emptyHint?: string;
}) {
  const error = allocationError(value);
  const set = (i: number, patch: Partial<Allocation>) => onChange(value.map((a, j) => (j === i ? { ...a, ...patch } : a)));

  function add() {
    if (value.length === 0) return onChange([{ memberId: "", pct: 100 }]);
    // Give the new person what is left, or split evenly when nothing is left.
    const used = value.reduce((s, a) => s + (a.pct || 0), 0);
    if (used < 100) return onChange([...value, { memberId: "", pct: Math.round((100 - used) * 100) / 100 }]);
    const even = Math.floor(100 / (value.length + 1));
    onChange([...value.map((a) => ({ ...a, pct: even })), { memberId: "", pct: 100 - even * value.length }]);
  }
  function remove(i: number) {
    const next = value.filter((_, j) => j !== i);
    onChange(next.length === 1 ? [{ ...next[0], pct: 100 }] : next);
  }

  return (
    <div>
      {value.length === 0 ? <p className="text-xs text-slate-400">{emptyHint}</p> : null}
      <div className="space-y-1.5">
        {value.map((a, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <select
              value={a.memberId}
              onChange={(e) => set(i, { memberId: e.target.value })}
              aria-label="Person"
              className={`${inputCls} min-w-0 flex-1`}
            >
              <option value="">Choose a person…</option>
              {people.map((p) => (
                <option key={p.id} value={p.id} disabled={value.some((x, j) => j !== i && x.memberId === p.id)}>
                  {p.name}
                  {p.role !== "Member" ? ` · ${p.role}` : ""}
                </option>
              ))}
            </select>
            <span className="relative shrink-0">
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={Number.isFinite(a.pct) ? a.pct : ""}
                onChange={(e) => set(i, { pct: e.target.value === "" ? 0 : Number(e.target.value) })}
                disabled={value.length === 1}
                aria-label="Percent of this share"
                className={`${inputCls} w-[4.5rem] pr-5 text-right tabular-nums disabled:bg-slate-50 disabled:text-slate-500`}
              />
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">%</span>
            </span>
            {amount != null ? (
              <span className="w-[4.75rem] shrink-0 text-right text-xs tabular-nums text-slate-600">
                {eur((amount * (a.pct || 0)) / 100)}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => remove(i)}
              aria-label="Remove this person"
              title="Remove"
              className="flex h-7 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-rose-600"
            >
              <svg width="11" height="11" viewBox="0 0 20 20" fill="none" aria-hidden>
                <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        {value.length < MAX_PEOPLE_PER_SHARE ? (
          <button type="button" onClick={add} className="text-xs font-medium text-brand-700 hover:underline">
            {value.length === 0 ? "+ Assign a person" : "+ Split with another person"}
          </button>
        ) : (
          <span className="text-[11px] text-slate-400">At most {MAX_PEOPLE_PER_SHARE} people per share.</span>
        )}
        {error ? <span className="text-[11px] text-rose-600">{error}</span> : null}
      </div>
    </div>
  );
}
