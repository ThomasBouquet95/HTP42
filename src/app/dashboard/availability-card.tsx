"use client";

import { useState } from "react";
import type { AvailabilityStatus } from "@/lib/airtable";
import { formatHumanDate } from "@/lib/dates";

type Choice = Exclude<AvailabilityStatus, "No response">;

const CHOICES: { value: Choice; label: string; hint: string; dot: string; on: string }[] = [
  { value: "Available", label: "Available", hint: "Open to a new mission", dot: "bg-emerald-500", on: "border-emerald-500 bg-emerald-50 text-emerald-900" },
  { value: "Partial", label: "Partly", hint: "Some days a week", dot: "bg-amber-500", on: "border-amber-500 bg-amber-50 text-amber-900" },
  { value: "Not available", label: "Not available", hint: "Fully booked", dot: "bg-rose-500", on: "border-rose-500 bg-rose-50 text-rose-900" },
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
    <section className="flex min-w-0 flex-col rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xs font-semibold text-slate-900">Your availability</h2>
        <span className="truncate text-[11px] text-slate-400">
          {saved.status && saved.updatedOn ? `Updated ${formatHumanDate(saved.updatedOn)}` : saved.status ? "" : "Not shared yet"}
        </span>
      </div>
      <p className="mt-1 text-xs text-slate-500">Tell the team if you can take on a new mission.</p>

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
                <span className={`h-2 w-2 shrink-0 rounded-full ${c.dot}`} aria-hidden />
                <span className="whitespace-nowrap text-xs font-medium">{c.label}</span>
              </span>
              {/* The hint has room only when the choices are stacked (phones). */}
              <span className={`truncate text-[11px] sm:hidden ${on ? "opacity-80" : "text-slate-400"}`}>{c.hint}</span>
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

      <div className="mt-3 flex min-h-[28px] items-center justify-between gap-3">
        <span className={`min-w-0 text-xs ${error ? "text-rose-600" : "text-emerald-700"}`} role="status">
          {error ? error : justSaved && !dirty ? "Saved. Thank you." : !status ? <span className="text-slate-400">Pick one to share it.</span> : null}
        </span>
        <button
          type="button"
          onClick={() => void save()}
          disabled={!status || !dirty || busy}
          className="shrink-0 rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </section>
  );
}
