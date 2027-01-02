"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PARTS = [
  { href: "/partner/network", label: "Network" },
  { href: "/partner/business", label: "Business" },
  { href: "/partner/finance", label: "Finance" },
];

// Phones have no sidebar, so the three parts of the Partner space are offered
// as a switch at the top of each of them.
export function PartnerPartsNav() {
  const pathname = usePathname() ?? "";
  return (
    <nav aria-label="Partner sections" className="mb-4 grid grid-cols-3 gap-0.5 rounded-lg bg-slate-100 p-0.5 sm:hidden">
      {PARTS.map((p) => {
        const active = pathname === p.href || pathname.startsWith(`${p.href}/`);
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-10 items-center justify-center rounded-md text-sm font-medium transition-colors ${
              active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
            }`}
          >
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}
