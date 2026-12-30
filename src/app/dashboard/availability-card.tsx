"use client";

import { useState } from "react";
import type { AvailabilityStatus } from "@/lib/airtable";
import { formatHumanDate } from "@/lib/dates";

type Choice = Exclude<AvailabilityStatus, "No response">;

// The whole card takes the colour of the saved answer, and an amber nudge until
// there is one, so it reads at a glance among the neutral figures.
const CARD_TONE: Record<Choice | "", string> = {
  "": "border-amber-300 bg-amber-50/70",
  Available: "border-emerald-300 bg-emerald-50/60",
  Partial: "border-amber-300 bg-amber-50/60",
  "Not available": "border-rose-300 bg-rose-50/60",
};
const ICON_TONE: Record<Choice | "", string> = {
  "": "bg-amber-500",
  Available: "bg-emerald-600",
  Partial: "bg-amber-500",
  "Not available": "bg-rose-600",
};

const CHOICES: { value: Choice; label: string; hint: string; dot: string; on: string }[] = [
  { value: "Available", label: "Available", hint: "Open to a new mission", dot: "bg-emerald-500", on: "border-emerald-600 bg-emerald-600 text-white" },
  { value: "Partial", label: "Partly", hint: "Some days a week", dot: "bg-amber-500", on: "border-amber-400 bg-amber-400 text-amber-950" },
  { value: "Not available", label: "Not available", hint: "Fully booked", dot: "bg-rose-500", on: "border-rose-600 bg-rose-600 text-white" },
];

const NOTE_MAX = 200;

// Lets every user tell the team, in two clicks, whether they can take on work.
export function AvailabilityCard({
  initialStatus,
  initialNote,
  initialUpdatedOn,
}: {
  initialStatus: AvailabilityStatus | "";
  initialNote: string;
  initialUpdatedOn: string;
}) {
  const savedChoice: Choice | "" = initialStatus === "No response" ? "" : initialStatus;
  const [saved, setSaved] = useState({ status: savedChoice, note: initialNote, updatedOn: initialUpdatedOn });
  const [status, setStatus] = useState<Choice | "">(savedChoice);
  const [note, setNote] = useState(initialNote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [justSaved, setJustSaved] = useState(false);

  const dirty = status !== saved.status || note.trim() !== saved.note;

  async function save() {
    if (!status || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save your availability.");
      setSaved({ status: data.status, note: data.note, updatedOn: data.updatedOn });
      setNote(data.note);
      setJustSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your availability.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`flex min-w-0 flex-col rounded-lg border px-5 pb-5 pt-4 transition-colors ${CARD_TONE[saved.status]}`}>
      <div className="flex items-center gap-2.5">
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white transition-colors ${ICON_TONE[saved.status]}`} aria-hidden>
          <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.5" y="4.5" width="13" height="12" rx="2" />
            <path d="M3.5 8.5h13M7 3v3M13 3v3" />
          </svg>
        </span>
        <h2 className="min-w-0 flex-1 text-sm font-semibold text-slate-900">Your availability</h2>
        <span className="truncate text-[11px] text-slate-600">
          {saved.status && saved.updatedOn ? `Updated ${formatHumanDate(saved.updatedOn)}` : saved.status ? "" : "Not shared yet"}
        </span>
      </div>
      <p className="mt-2 text-xs text-slate-700">Tell the team if you can take on a new mission.</p>

      <div role="radiogroup" aria-label="Your availability" className="mt-3 grid gap-2 sm:grid-cols-3">
        {CHOICES.map((c) => {
          const on = status === c.value;
          return (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setStatus(c.value);
                setJustSaved(false);
              }}
              className={`flex min-w-0 items-center justify-between gap-3 rounded-md border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
                on ? c.on : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span className={`h-2 w-2 shrink-0 rounded-full ${on ? "bg-current" : c.dot}`} aria-hidden />
                <span className="whitespace-nowrap text-xs font-medium">{c.label}</span>
              </span>
              {/* The hint has room only when the choices are stacked (phones). */}
              <span className={`truncate text-[11px] sm:hidden ${on ? "opacity-90" : "text-slate-500"}`}>{c.hint}</span>
            </button>
          );
        })}
      </div>

      <label className="mt-3 block">
        <input
          type="text"
          value={note}
          maxLength={NOTE_MAX}
          onChange={(e) => {
            setNote(e.target.value);
            setJustSaved(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && dirty) void save();
          }}
          aria-label="Details"
          placeholder="e.g. 3 days a week from February"
          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
      </label>

      <div className="mt-auto flex min-h-[28px] items-center justify-between gap-3 pt-3">
        <span className={`min-w-0 text-xs ${error ? "text-rose-600" : "text-emerald-700"}`} role="status">
          {error ? error : justSaved && !dirty ? "Saved. Thank you." : !status ? <span className="text-slate-600">Pick one to share it.</span> : null}
        </span>
        <button
          type="button"
          onClick={() => void save()}
          disabled={!status || !dirty || busy}
          className="shrink-0 rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-white/70 disabled:text-slate-400"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </section>
  );
}
