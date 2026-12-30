import Link from "next/link";
import type { Announcement } from "@/lib/announcement-rules";
import { formatHumanDate } from "@/lib/dates";

// News from the HTP42 team for the whole network, newest first.
export function AnnouncementsCard({ items, canManage }: { items: Announcement[]; canManage: boolean }) {
  return (
    <section className="min-w-0 rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-5">
        <h2 className="text-xs font-semibold text-slate-900">Announcements</h2>
        {canManage ? (
          <Link href="/admin/announcements" className="text-xs font-medium text-brand-700 hover:underline">
            Manage
          </Link>
        ) : null}
      </div>
      {items.length === 0 ? (
        <p className="px-5 pb-5 text-xs leading-relaxed text-slate-500">
          Nothing new right now. Open roles and news from the HTP42 team show up here.
        </p>
      ) : (
        <ul className="max-h-80 overflow-y-auto">
          {items.map((a) => (
            <li key={a.id} className="border-t border-slate-100 px-5 py-3">
              <div className="flex items-baseline gap-3">
                <h3 className="min-w-0 flex-1 break-words text-xs font-medium text-slate-900">{a.title}</h3>
                <time className="shrink-0 whitespace-nowrap text-[11px] text-slate-400">
                  {formatHumanDate(a.createdAt.slice(0, 10) || null)}
                </time>
              </div>
              {a.body ? (
                <p className="mt-1 whitespace-pre-line break-words text-xs leading-relaxed text-slate-600">{a.body}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
