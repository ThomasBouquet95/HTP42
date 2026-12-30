"use client";

import { useState } from "react";
import type { Announcement } from "@/lib/announcement-rules";
import { formatHumanDate } from "@/lib/dates";

const NEW_FOR_DAYS = 7;

function isNew(createdAt: string, today: string): boolean {
  const day = createdAt.slice(0, 10);
  if (!day) return false;
  const age = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000;
  return age >= 0 && age <= NEW_FOR_DAYS;
}

// News from the HTP42 team for the whole network, newest first. Kept short:
// each message shows one line until it is opened.
export function AnnouncementsCard({
  items,
  today,
}: {
  items: Pick<Announcement, "id" | "title" | "body" | "createdAt">[];
  today: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  // Use the room there is: one announcement is shown in full, two get a few
  // lines each, more than that one line each. A click opens any of them.
  const preview = items.length <= 1 ? "" : items.length === 2 ? "line-clamp-3 whitespace-pre-line break-words" : "truncate";
  return (
    // On wide screens the card is exactly as tall as the availability card
    // beside it, and the list scrolls inside.
    <section className="relative min-h-[7rem] min-w-0 overflow-hidden rounded-lg border border-brand-200 bg-brand-50/60">
      <div className="flex flex-col lg:absolute lg:inset-0">
      <div className="flex shrink-0 items-center gap-2 px-4 py-2.5">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white" aria-hidden>
          <svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 8.2v3.6h2.6L11.5 15V5L5.6 8.2H3z" />
            <path d="M14.2 7.4a3.6 3.6 0 010 5.2" />
          </svg>
        </span>
        <h2 className="text-xs font-semibold text-slate-900">Announcements</h2>
        {items.length === 0 ? <span className="truncate text-xs text-slate-500">Nothing new right now.</span> : null}
      </div>
      {items.length > 0 ? (
        <ul className="max-h-56 overflow-y-auto border-t border-brand-200/70 bg-white/70 lg:max-h-none lg:min-h-0 lg:flex-1">
          {items.map((a) => {
            const expanded = open === a.id || items.length <= 1;
            return (
              <li key={a.id} className="border-b border-brand-200/70 last:border-b-0">
                <button
                  type="button"
                  onClick={() => setOpen(expanded ? null : a.id)}
                  aria-expanded={expanded}
                  className="block w-full px-4 py-2 text-left hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500/40"
                >
                  <span className="flex items-baseline gap-2">
                    {isNew(a.createdAt, today) ? (
                      <span className="shrink-0 rounded-full bg-brand-600 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-white">
                        New
                      </span>
                    ) : null}
                    <span className={`min-w-0 flex-1 text-xs font-semibold text-slate-900 ${expanded ? "break-words" : "truncate"}`}>
                      {a.title}
                    </span>
                    <time className="shrink-0 whitespace-nowrap text-[11px] text-slate-500">
                      {formatHumanDate(a.createdAt.slice(0, 10) || null)}
                    </time>
                  </span>
                  {a.body ? (
                    <span
                      className={`mt-0.5 block text-xs leading-relaxed text-slate-600 ${
                        expanded ? "whitespace-pre-line break-words" : preview
                      }`}
                    >
                      {a.body}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      </div>
    </section>
  );
}
