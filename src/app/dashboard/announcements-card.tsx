import Link from "next/link";
import type { Announcement } from "@/lib/announcement-rules";
import { formatHumanDate } from "@/lib/dates";

const NEW_FOR_DAYS = 7;

function isNew(createdAt: string, today: string): boolean {
  const day = createdAt.slice(0, 10);
  if (!day) return false;
  const age = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000;
  return age >= 0 && age <= NEW_FOR_DAYS;
}

// News from the HTP42 team for the whole network, newest first. Tinted in the
// brand colour so it stands apart from the figures below it.
export function AnnouncementsCard({
  items,
  today,
  canManage,
}: {
  items: Announcement[];
  today: string;
  canManage: boolean;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-lg border border-brand-200 bg-brand-50/60">
      <div className="flex items-center gap-2.5 px-5 pb-3 pt-4">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white" aria-hidden>
          <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 8.2v3.6h2.6L11.5 15V5L5.6 8.2H3z" />
            <path d="M14.2 7.4a3.6 3.6 0 010 5.2" />
            <path d="M6.2 11.8l.9 3.7" />
          </svg>
        </span>
        <h2 className="min-w-0 flex-1 text-sm font-semibold text-slate-900">
          Announcements
          {items.length > 0 ? <span className="ml-2 text-xs font-medium text-brand-700">{items.length}</span> : null}
        </h2>
        {canManage ? (
          <Link href="/admin/announcements" className="text-xs font-medium text-brand-700 hover:underline">
            Manage
          </Link>
        ) : null}
      </div>
      {items.length === 0 ? (
        <p className="px-5 pb-5 text-xs leading-relaxed text-slate-600">
          Nothing new right now. Open roles and news from the HTP42 team show up here.
        </p>
      ) : (
        <ul className="max-h-80 overflow-y-auto">
          {items.map((a) => (
            <li key={a.id} className="border-t border-brand-200/70 bg-white/70 px-5 py-3">
              <div className="flex items-baseline gap-3">
                <h3 className="min-w-0 flex-1 break-words text-[13px] font-semibold text-slate-900">
                  {isNew(a.createdAt, today) ? (
                    <span className="mr-2 inline-block rounded-full bg-brand-600 px-1.5 py-px align-[1px] text-[10px] font-semibold uppercase tracking-wide text-white">
                      New
                    </span>
                  ) : null}
                  {a.title}
                </h3>
                <time className="shrink-0 whitespace-nowrap text-[11px] text-slate-500">
                  {formatHumanDate(a.createdAt.slice(0, 10) || null)}
                </time>
              </div>
              {a.body ? (
                <p className="mt-1 whitespace-pre-line break-words text-xs leading-relaxed text-slate-700">{a.body}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
