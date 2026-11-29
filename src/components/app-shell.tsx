"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { isAdmin, isPartnerRoleName, type SessionPayload } from "@/lib/session";
import type { SidebarNavCategory } from "@/components/admin-tabs";
import { Heartbeat } from "@/components/heartbeat";
import { ReportIssueButton } from "@/components/report-issue-button";
import { DemoModeToggle } from "@/components/demo-mode";

type NavItem = { href: string; label: string; match: (p: string) => boolean; icon: React.ReactNode };

const BASE_NAV: NavItem[] = [
  { href: "/dashboard", label: "Home", match: (p) => p === "/dashboard" || p.startsWith("/dashboard/"), icon: <HomeIcon /> },
  {
    href: "/timesheets/projects",
    label: "Projects",
    match: (p) => p.startsWith("/timesheets") || p === "/summary" || p.startsWith("/summary/"),
    icon: <FolderIcon />,
  },
];
const PARTNER_NAV: NavItem[] = [
  { href: "/partner", label: "Partner", match: (p) => p === "/partner" || p.startsWith("/partner/"), icon: <HandshakeIcon /> },
  { href: "/tasks", label: "Tasks", match: (p) => p === "/tasks" || p.startsWith("/tasks/"), icon: <TasksIcon /> },
  { href: "/profile", label: "Profile", match: (p) => p === "/profile" || p.startsWith("/profile/"), icon: <UserIcon /> },
];

export function AppShell({
  session,
  photoUrl,
  canAccessAdmin,
  adminCategories,
  children,
}: {
  session: SessionPayload;
  photoUrl?: string | null;
  canAccessAdmin: boolean;
  adminCategories: SidebarNavCategory[];
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const [drawer, setDrawer] = useState(false);
  // Close the mobile drawer whenever navigation happens.
  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer]);

  const admin = canAccessAdmin || isAdmin(session);
  const partnerTier = admin || isPartnerRoleName(session.role);
  const mainItems = useMemo(() => [...BASE_NAV, ...(partnerTier ? PARTNER_NAV : [])], [partnerTier]);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Heartbeat />

      {/* Desktop rail */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white sm:flex">
        <SidebarInner
          session={session}
          photoUrl={photoUrl}
          admin={admin}
          mainItems={mainItems}
          adminCategories={adminCategories}
          pathname={pathname}
        />
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-200 bg-white/90 px-3 py-2 backdrop-blur sm:hidden">
          <button
            type="button"
            onClick={() => setDrawer(true)}
            aria-label="Open menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            </svg>
          </button>
          <Image src="/htp42-mark.png" alt="HTP42" width={580} height={326} className="h-6 w-auto" priority />
          <span className="flex-1" />
          <Avatar photoUrl={photoUrl} session={session} />
        </header>

        {children}
      </div>

      {/* Mobile drawer */}
      {drawer ? (
        <div className="fixed inset-0 z-50 sm:hidden">
          <div className="htp-backdrop-in absolute inset-0 bg-slate-900/40" onClick={() => setDrawer(false)} />
          <aside className="htp-panel-in absolute inset-y-0 left-0 flex w-[17rem] max-w-[82%] flex-col border-r border-slate-200 bg-white shadow-xl">
            <SidebarInner
              session={session}
              photoUrl={photoUrl}
              admin={admin}
              mainItems={mainItems}
              adminCategories={adminCategories}
              pathname={pathname}
            />
          </aside>
        </div>
      ) : null}
    </div>
  );
}

function SidebarInner({
  session,
  photoUrl,
  admin,
  mainItems,
  adminCategories,
  pathname,
}: {
  session: SessionPayload;
  photoUrl?: string | null;
  admin: boolean;
  mainItems: NavItem[];
  adminCategories: SidebarNavCategory[];
  pathname: string;
}) {
  const roleLabel = session.role || "Member";
  return (
    <>
      {/* Brand */}
      <div className="flex items-center gap-2 px-3.5 py-3.5">
        <Link href="/dashboard" aria-label="HTP42 home" className="flex items-center">
          <Image src="/htp42-mark.png" alt="HTP42" width={580} height={326} className="h-6 w-auto" priority />
        </Link>
      </div>

      {/* Nav (scrolls) */}
      <nav className="flex-1 overflow-y-auto px-2 pb-2">
        <div className="flex flex-col gap-0.5">
          {mainItems.map((item) => (
            <NavLink key={item.href} href={item.href} label={item.label} icon={item.icon} active={item.match(pathname)} />
          ))}
        </div>

        {admin && adminCategories.length > 0 ? (
          <div className="mt-4 flex flex-col gap-0.5">
            {adminCategories.map((cat) => (
              <AdminGroup key={cat.key} cat={cat} pathname={pathname} />
            ))}
          </div>
        ) : null}
      </nav>

      {/* Footer */}
      <div className="border-t border-slate-200 p-2">
        {admin ? (
          <div className="mb-1.5 flex items-center gap-1.5 px-1">
            <ReportIssueButton />
            <DemoModeToggle />
          </div>
        ) : null}
        <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50">
          <Avatar photoUrl={photoUrl} session={session} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-slate-800">{session.fullName || session.email}</div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
              <span className="font-mono">{session.memberCode}</span>
              <span className="rounded bg-slate-100 px-1 py-px font-medium text-slate-500">{roleLabel}</span>
            </div>
          </div>
          <form action="/api/auth/signout" method="post">
            <button type="submit" title="Sign out" aria-label="Sign out" className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    </>
  );
}

function NavLink({ href, label, icon, active }: { href: string; label: string; icon: React.ReactNode; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
        active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      }`}
    >
      <span className={`[&>svg]:h-[15px] [&>svg]:w-[15px] ${active ? "text-brand-600" : "text-slate-400 group-hover:text-slate-600"}`}>{icon}</span>
      {label}
    </Link>
  );
}

function AdminGroup({ cat, pathname }: { cat: SidebarNavCategory; pathname: string }) {
  // Sections are open by default (everything visible), collapsible to tidy up.
  const [open, setOpen] = useState(true);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 transition-colors hover:text-slate-600"
      >
        <svg viewBox="0 0 16 16" width="9" height="9" className={`transition-transform ${open ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
          <path d="M6 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {cat.label}
      </button>
      {open ? (
        <div className="flex flex-col gap-0.5 pb-1">
          {cat.pages.map((p) => {
            const active = pathname === p.href || pathname.startsWith(`${p.href}/`);
            return (
              <Link
                key={p.key}
                href={p.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-md py-1.5 pl-7 pr-2.5 text-[13px] transition-colors ${
                  active ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {p.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function Avatar({ photoUrl, session }: { photoUrl?: string | null; session: SessionPayload }) {
  const effective = photoUrl ?? session.photoUrl ?? null;
  return (
    <span className="relative inline-flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-50 text-[10px] font-semibold text-brand-700 ring-1 ring-slate-200">
      {effective ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={effective} alt="" className="h-full w-full object-cover" />
      ) : (
        <span>{initials(session.fullName, session.email)}</span>
      )}
    </span>
  );
}

function initials(fullName: string, email: string): string {
  const src = fullName || email || "?";
  const parts = src.trim().split(/[\s@.]+/).filter(Boolean);
  if (!parts.length) return "?";
  return `${parts[0][0] ?? ""}${parts.length > 1 ? parts[parts.length - 1][0] : ""}`.toUpperCase();
}

// --- icons (stroke, inherit color) ---
const ip = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
function HomeIcon() { return <svg {...ip}><path d="M4 10.5 12 4l8 6.5" /><path d="M6 9.5V20h12V9.5" /></svg>; }
function FolderIcon() { return <svg {...ip}><path d="M3 7a1 1 0 0 1 1-1h4.5l2 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /></svg>; }
function TasksIcon() { return <svg {...ip}><rect x="4" y="4" width="16" height="16" rx="2.5" /><path d="M8.5 12l2.4 2.4 4.6-5" /></svg>; }
function UserIcon() { return <svg {...ip}><circle cx="12" cy="8" r="3.2" /><path d="M5.5 19c1-3.1 3.6-4.6 6.5-4.6s5.5 1.5 6.5 4.6" /></svg>; }
function HandshakeIcon() { return <svg {...ip}><path d="M8 11.5 10.2 9.3a1.6 1.6 0 0 1 2.3 0l3.3 3.3a1.3 1.3 0 0 1-1.9 1.8l-.6-.6" /><path d="M12.5 10.5 10 13a1.3 1.3 0 0 1-1.9-1.8L11 8.3a2 2 0 0 1 1.6-.6l2.9.3L21 9" /><path d="M3 9l2.5-.8L9 11" /></svg>; }
