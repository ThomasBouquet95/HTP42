"use client";

import { useState } from "react";
import { WEEK_LABEL, WEEK_STATES, weekLabel, type WeekState } from "@/lib/availability-weeks";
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

// The coming weeks, one chip each. They start from the user's staffings; a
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

  const confirmed = !!updatedOn;
  const dirty = note.trim() !== savedNote || weeks.some((w, i) => w.value !== savedWeeks[i]?.value);
  const changed = weeks.some((w) => w.value !== w.auto);

  const setWeek = (monday: string, value: WeekState) => {
    setWeeks((prev) => prev.map((w) => (w.monday === monday ? { ...w, value } : w)));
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

      <div className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-6" role="group" aria-label="Your availability for the coming weeks">
        {weeks.map((w) => (
          <button
            key={w.monday}
            type="button"
            onClick={() => setWeek(w.monday, nextState(w.value))}
            aria-label={`Week of ${weekLabel(w.monday)}: ${WEEK_LABEL[w.value]}. Click to change.`}
            title={w.value !== w.auto ? `Changed by you (your projects suggest ${WEEK_LABEL[w.auto].toLowerCase()})` : "From your projects. Click to change."}
            className={`relative min-w-0 rounded-md border px-1 py-1 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${CHIP[w.value]}`}
          >
            <span className="block truncate text-[11px] font-medium leading-tight opacity-70">{weekLabel(w.monday)}</span>
            <span className="flex items-center justify-center gap-1 text-xs font-semibold leading-tight">
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[w.value]}`} aria-hidden />
              {WEEK_LABEL[w.value]}
            </span>
            {w.value !== w.auto ? <span className="absolute right-1 top-1 h-1 w-1 rounded-full bg-slate-500" aria-hidden /> : null}
          </button>
        ))}
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-3 text-[11px] text-slate-500">
        <span className="truncate">Week starting on the date shown. Click a week to change it.</span>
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
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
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
