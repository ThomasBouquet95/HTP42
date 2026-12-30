"use client";

import { useState } from "react";
import { MONTHS_PER_PAGE, WEEK_LABEL, WEEK_STATES, groupByMonth, weekLabel, type WeekState } from "@/lib/availability-weeks";
import { formatHumanDate } from "@/lib/dates";

type Week = { monday: string; auto: WeekState; value: WeekState };

const CHIP: Record<WeekState, string> = {
  A: "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100",
  P: "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100",
  N: "border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100",
};
const DOT: Record<WeekState, string> = { A: "bg-emerald-500", P: "bg-amber-500", N: "bg-rose-500" };

const NOTE_MAX = 200;
const nextState = (s: WeekState): WeekState => WEEK_STATES[(WEEK_STATES.indexOf(s) + 1) % WEEK_STATES.length];

// The coming year, one square per week, six months at a time. They start from the user's staffings; a
// click on a week changes it (free, partly, busy), and Save tells the team.
export function AvailabilityCard({
  initialWeeks,
  initialNote,
  initialUpdatedOn,
}: {
  initialWeeks: Week[];
  initialNote: string;
  initialUpdatedOn: string;
}) {
  const [weeks, setWeeks] = useState(initialWeeks);
  const [savedWeeks, setSavedWeeks] = useState(initialWeeks);
  const [note, setNote] = useState(initialNote);
  const [savedNote, setSavedNote] = useState(initialNote);
  const [updatedOn, setUpdatedOn] = useState(initialUpdatedOn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const [page, setPage] = useState(0);

  const months = groupByMonth(weeks);
  const pages = Math.max(1, Math.ceil(months.length / MONTHS_PER_PAGE));
  const visible = months.slice(page * MONTHS_PER_PAGE, (page + 1) * MONTHS_PER_PAGE);
  const from = visible[0];
  const to = visible[visible.length - 1];

  const confirmed = !!updatedOn;
  const dirty = note.trim() !== savedNote || weeks.some((w, i) => w.value !== savedWeeks[i]?.value);
  const changed = weeks.some((w) => w.value !== w.auto);

  const setWeek = (monday: string, value: WeekState) => {
    setWeeks((prev) => prev.map((w) => (w.monday === monday ? { ...w, value } : w)));
    setJustSaved(false);
  };

  const setMonth = (key: string, value: WeekState) => {
    setWeeks((prev) => prev.map((w) => (w.monday.startsWith(key) ? { ...w, value } : w)));
    setJustSaved(false);
  };

  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weeks: Object.fromEntries(weeks.map((w) => [w.monday, w.value])), note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save your availability.");
      setSavedWeeks(weeks);
      setSavedNote(data.note);
      setNote(data.note);
      setUpdatedOn(data.updatedOn);
      setJustSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your availability.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`min-w-0 rounded-lg border bg-white px-4 py-2.5 ${confirmed ? "border-slate-200" : "border-amber-300"}`}>
      <div className="flex items-center gap-2">
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white ${confirmed ? "bg-emerald-600" : "bg-amber-500"}`} aria-hidden>
          <svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.5" y="4.5" width="13" height="12" rx="2" />
            <path d="M3.5 8.5h13M7 3v3M13 3v3" />
          </svg>
        </span>
        <h2 className="text-xs font-semibold text-slate-900">Your availability</h2>
        <span
          className={`min-w-0 flex-1 truncate text-right text-[11px] ${error ? "text-rose-600" : confirmed ? "text-slate-500" : "text-amber-700"}`}
          role="status"
        >
          {error
            ? error
            : justSaved && !dirty
              ? "Saved. Thank you."
              : confirmed
                ? `Updated ${formatHumanDate(updatedOn)}`
                : "From your projects, please confirm"}
        </span>
      </div>

      {pages > 1 && from && to ? (
        <div className="mt-2 flex items-center gap-1">
          <span className="flex-1 text-[11px] font-medium text-slate-700" aria-live="polite">
            {from.label}
            {from.year === to.year ? "" : ` ${from.year}`} to {to.label} {to.year}
          </span>
          <PageArrow direction="previous" disabled={page === 0} onClick={() => setPage(page - 1)} />
          <PageArrow direction="next" disabled={page === pages - 1} onClick={() => setPage(page + 1)} />
        </div>
      ) : null}

      {/* One row per month, one square per week (the number is its Monday). */}
      <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1" role="group" aria-label="Your availability for the coming weeks">
        {visible.map((g) => (
          <div key={g.key} className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setMonth(g.key, nextState(g.weeks[0].value))}
              title={`Change all of ${g.label}`}
              className="w-7 shrink-0 rounded text-left text-[11px] font-medium text-slate-500 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
            >
              {g.label}
            </button>
            {g.weeks.map((w) => (
              <button
                key={w.monday}
                type="button"
                onClick={() => setWeek(w.monday, nextState(w.value))}
                aria-label={`Week of ${weekLabel(w.monday)}: ${WEEK_LABEL[w.value]}. Click to change.`}
                title={`Week of ${weekLabel(w.monday)}: ${WEEK_LABEL[w.value]}${w.value !== w.auto ? ` (changed by you, your projects suggest ${WEEK_LABEL[w.auto].toLowerCase()})` : ""}`}
                className={`relative h-6 min-w-0 max-w-[2.5rem] flex-1 rounded border text-center text-[11px] font-semibold tabular-nums leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${CHIP[w.value]}`}
              >
                {Number(w.monday.slice(8))}
                {w.value !== w.auto ? <span className="absolute right-0.5 top-0.5 h-1 w-1 rounded-full bg-slate-600" aria-hidden /> : null}
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
        {WEEK_STATES.map((s) => (
          <span key={s} className="inline-flex items-center gap-1">
            <span className={`h-1.5 w-1.5 rounded-full ${DOT[s]}`} aria-hidden />
            {WEEK_LABEL[s]}
          </span>
        ))}
        <span className="min-w-0 flex-1 truncate">Click a week or a month to change it.</span>
        {changed ? (
          <button
            type="button"
            onClick={() => {
              setWeeks((prev) => prev.map((w) => ({ ...w, value: w.auto })));
              setJustSaved(false);
            }}
            className="shrink-0 font-medium text-brand-700 hover:underline"
          >
            Reset to my projects
          </button>
        ) : null}
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        {/* On a phone every field is set at 16px, or iOS zooms the page when it
            is tapped. Here that is far larger than the card around it, so the
            field is drawn at three quarters of its size: 12px to the eye. */}
        <span className="relative block min-w-0 flex-1 max-sm:h-8 max-sm:overflow-hidden">
          <input
          type="text"
          value={note}
          maxLength={NOTE_MAX}
          onChange={(e) => {
            setNote(e.target.value);
            setJustSaved(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (dirty || !confirmed)) void save();
          }}
          aria-label="Details"
          placeholder="Details, e.g. 3 days a week"
          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-brand-500/20 max-sm:absolute max-sm:left-0 max-sm:top-0 max-sm:h-[133.33%] max-sm:w-[133.33%] max-sm:origin-top-left max-sm:scale-75"
        />
        </span>
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy || (confirmed && !dirty)}
          className="shrink-0 rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
        >
          {busy ? "Saving…" : confirmed || dirty ? "Save" : "Confirm"}
        </button>
      </div>
    </section>
  );
}

function PageArrow({
  direction,
  disabled,
  onClick,
}: {
  direction: "previous" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  const label = direction === "next" ? "Next six months" : "Previous six months";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:border-slate-200"
    >
      <svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={direction === "next" ? "M7.5 4.5 13 10l-5.5 5.5" : "M12.5 4.5 7 10l5.5 5.5"} />
      </svg>
    </button>
  );
}
