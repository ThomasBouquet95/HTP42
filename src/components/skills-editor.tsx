"use client";

import { useEffect, useRef, useState } from "react";

const MAX_LENGTH = 60;

// A member's skills as chips. With `editable`, add one by typing and pressing
// Enter (or a comma), click a chip to rename it, and use its × to remove it.
// Every change saves straight away; a failed save puts the previous list back.
export function SkillsEditor({
  memberId,
  initial,
  editable = true,
  onSaved,
}: {
  memberId: string;
  initial: string[];
  editable?: boolean;
  onSaved?: (skills: string[]) => void;
}) {
  const [skills, setSkills] = useState<string[]>(initial);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    setSkills(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberId]);

  async function save(next: string[], previous: string[]) {
    setSkills(next);
    setError(null);
    setSaving(true);
    const mine = ++seq.current;
    try {
      const res = await fetch(`/api/members/${encodeURIComponent(memberId)}/skills`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ skills: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { skills?: string[]; error?: string };
      if (!res.ok || !data.skills) throw new Error(data.error ?? "Could not save the skills.");
      // Only the latest save decides what is shown.
      if (mine === seq.current) {
        setSkills(data.skills);
        onSaved?.(data.skills);
      }
    } catch (e) {
      if (mine === seq.current) {
        setSkills(previous);
        setError(e instanceof Error ? e.message : "Could not save the skills.");
      }
    } finally {
      if (mine === seq.current) setSaving(false);
    }
  }

  const has = (list: string[], s: string, except = -1) =>
    list.some((x, i) => i !== except && x.toLowerCase() === s.toLowerCase());

  function add() {
    const parts = draft.split(",").map((s) => s.replace(/\s+/g, " ").trim().slice(0, MAX_LENGTH)).filter(Boolean);
    setDraft("");
    if (parts.length === 0) return;
    const next = [...skills];
    for (const p of parts) if (!has(next, p)) next.push(p);
    if (next.length !== skills.length) void save(next, skills);
  }

  function commitEdit() {
    if (editing === null) return;
    const i = editing;
    const text = editText.replace(/\s+/g, " ").trim().slice(0, MAX_LENGTH);
    setEditing(null);
    if (text === skills[i]) return;
    // Emptied or now a duplicate of another skill: remove it.
    const next = !text || has(skills, text, i) ? skills.filter((_, j) => j !== i) : skills.map((s, j) => (j === i ? text : s));
    void save(next, skills);
  }

  if (!editable) {
    return skills.length ? (
      <div className="flex flex-wrap gap-1.5">
        {skills.map((s) => (
          <span key={s} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{s}</span>
        ))}
      </div>
    ) : (
      <span className="text-xs text-slate-400">—</span>
    );
  }

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-1.5">
        {skills.map((s, i) =>
          editing === i ? (
            <input
              key={`edit-${i}`}
              autoFocus
              value={editText}
              maxLength={MAX_LENGTH}
              onChange={(e) => setEditText(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitEdit();
                if (e.key === "Escape") setEditing(null);
              }}
              aria-label="Rename skill"
              className="h-6 w-36 rounded-md border border-brand-500 bg-white px-2 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          ) : (
            <span key={s} className="group inline-flex h-6 max-w-full items-center rounded-md bg-slate-100 text-xs text-slate-700 hover:bg-slate-200/70">
              <button
                type="button"
                title="Click to rename"
                onClick={() => {
                  setEditing(i);
                  setEditText(s);
                }}
                className="truncate py-0.5 pl-2 pr-1"
              >
                {s}
              </button>
              <button
                type="button"
                aria-label={`Remove ${s}`}
                title="Remove"
                onClick={() => void save(skills.filter((_, j) => j !== i), skills)}
                className="mr-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-300/60 hover:text-slate-700"
              >
                <svg width="10" height="10" viewBox="0 0 20 20" fill="none" aria-hidden>
                  <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </span>
          ),
        )}
        <input
          value={draft}
          maxLength={200}
          onChange={(e) => {
            const v = e.target.value;
            if (v.endsWith(",")) {
              setDraft(v);
              // add on comma
              queueMicrotask(add);
            } else setDraft(v);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          onBlur={add}
          placeholder={skills.length ? "Add a skill…" : "Add a skill, press Enter…"}
          aria-label="Add a skill"
          className="h-6 w-40 rounded-md border border-dashed border-slate-300 bg-white px-2 text-xs text-slate-700 placeholder:text-slate-400 hover:border-slate-400 focus:border-solid focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
        {saving ? <span className="text-[11px] text-slate-400">Saving…</span> : null}
      </div>
      {error ? <p className="mt-1 text-[11px] text-rose-600">{error}</p> : null}
    </div>
  );
}
