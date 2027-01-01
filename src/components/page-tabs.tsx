"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Underline tabs that switch between sibling pages (each tab is its own URL),
// so two closely related lists read as one page — e.g. Members | Candidates.
export function PageTabs({ tabs }: { tabs: { href: string; label: string }[] }) {
  const pathname = usePathname() ?? "";
  return (
    <div role="tablist" className="no-scrollbar -mx-4 mb-4 flex items-center gap-5 overflow-x-auto border-b border-slate-200 px-4 sm:mx-0 sm:px-0">
      {tabs.map((t) => {
        // The longest matching tab wins, so /admin/members/kpis lights up its
        // own tab and not also Members.
        const matches = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
        const best = tabs.filter((x) => matches(x.href)).sort((x, y) => y.href.length - x.href.length)[0];
        const active = best?.href === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            role="tab"
            aria-selected={active}
            className={`-mb-px shrink-0 whitespace-nowrap border-b-2 pb-2 pt-1 text-xs font-medium transition-colors max-sm:pb-3 max-sm:pt-2 ${
              active ? "border-brand-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}

// The tab pairs, shared by the pages on both sides of each pair.
export const NETWORK_TABS = [
  { href: "/admin/members", label: "Members" },
  { href: "/admin/candidates", label: "Candidates" },
  { href: "/admin/members/kpis", label: "Network KPIs" },
  { href: "/admin/announcements", label: "Announcements" },
  { href: "/admin/availabilities", label: "Availabilities" },
  { href: "/admin/skills", label: "Skills" },
];
export const PROJECT_TABS = [
  { href: "/admin/projects", label: "Projects" },
  { href: "/admin/opportunities", label: "Opportunities" },
];
export const CLIENT_TABS = [
  { href: "/admin/clients", label: "Clients" },
  { href: "/admin/surveys", label: "Client feedback" },
];
