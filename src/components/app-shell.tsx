"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { isAdmin, isPartnerRoleName, type SessionPayload } from "@/lib/session";
import type { SidebarNavCategory } from "@/lib/sidebar-nav";
import { Heartbeat } from "@/components/heartbeat";
import { ReportIssueButton } from "@/components/report-issue-button";
import { DemoModeToggle } from "@/components/demo-mode";

// The app frame: a left sidebar (desktop rail, mobile drawer) that carries all
// navigation, a ⌘K quick-jump, and the account menu. Pages render to its right
// at full width.

type NavItem = { href: string; label: string; match: (p: string) => boolean; icon: React.ReactNode };

const under = (base: string) => (p: string) => p === base || p.startsWith(`${base}/`);

// A sidebar page is active on its own route and on its tab siblings.
const pageActive = (p: { href: string; also?: string[] }, pathname: string) =>
  under(p.href)(pathname) || (p.also ?? []).some((h) => under(h)(pathname));

const BASE_NAV: NavItem[] = [
  { href: "/dashboard", label: "Home", match: under("/dashboard"), icon: <HomeIcon /> },
  {
    href: "/timesheets/projects",
    label: "Projects",
    match: (p) => under("/timesheets")(p) || under("/summary")(p),
    icon: <FolderIcon />,
  },
  { href: "/skills", label: "Skills", match: under("/skills"), icon: <SparkIcon /> },
];
const PARTNER_NAV: NavItem[] = [
  { href: "/partner", label: "Partner", match: under("/partner"), icon: <HandshakeIcon /> },
  { href: "/tasks", label: "Tasks", match: under("/tasks"), icon: <TasksIcon /> },
  { href: "/profile", label: "Profile", match: under("/profile"), icon: <UserIcon /> },
];

// The three parts of the Partner space, shown under "Partner" while you're in it.
const PARTNER_PARTS = [
  { href: "/partner/network", label: "Network" },
  { href: "/partner/business", label: "Business" },
  { href: "/partner/finance", label: "Finance" },
];

const ALSO_LABELS: Record<string, string> = {
  "/admin/candidates": "Candidates",
  "/admin/announcements": "Announcements",
  "/admin/availabilities": "Availabilities",
  "/admin/skills": "Skills",
  "/admin/opportunities": "Opportunities",
  "/admin/surveys": "Client feedback",
};

const SECTION_ICONS: Record<string, React.ReactNode> = {
  people: <PeopleIcon />,
  delivery: <BriefcaseIcon />,
  finance: <ChartIcon />,
  legal: <ScaleIcon />,
  settings: <GearIcon />,
};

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
  const [palette, setPalette] = useState(false);

  useEffect(() => setDrawer(false), [pathname]);
  // Phones have a bottom bar: keep page content and toasts clear of it
  // (see globals.css).
  useEffect(() => {
    document.body.classList.add("has-mobile-nav");
    return () => document.body.classList.remove("has-mobile-nav");
  }, []);
  // ⌘K / Ctrl+K opens the quick-jump from anywhere; Esc closes overlays.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
      } else if (e.key === "Escape") {
        setDrawer(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const admin = canAccessAdmin || isAdmin(session);
  const partnerTier = admin || isPartnerRoleName(session.role);
  const mainItems = useMemo(() => [...BASE_NAV, ...(partnerTier ? PARTNER_NAV : [])], [partnerTier]);
  const sections = admin ? adminCategories : [];

  // Everything reachable, flattened for the quick-jump.
  const destinations = useMemo(
    () => [
      ...mainItems.flatMap((i) =>
        i.href === "/partner"
          ? PARTNER_PARTS.map((p) => ({ href: p.href, label: p.label, group: "Partner" }))
          : [{ href: i.href, label: i.label, group: "Workspace" }],
      ),
      ...sections.flatMap((s) =>
        s.pages.flatMap((p) => [
          { href: p.href, label: p.label, group: s.label },
          ...(p.also ?? []).map((h) => ({ href: h, label: ALSO_LABELS[h] ?? h, group: s.label })),
        ]),
      ),
    ],
    [mainItems, sections],
  );

  const sidebar = (
    <Sidebar
      session={session}
      photoUrl={photoUrl}
      admin={admin}
      partnerTier={partnerTier}
      mainItems={mainItems}
      sections={sections}
      pathname={pathname}
      onSearch={() => setPalette(true)}
    />
  );

  return (
    <div className="flex min-h-screen bg-white">
      <Heartbeat />

      <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col border-r border-slate-200 bg-slate-50/70 sm:flex">
        {sidebar}
      </aside>

      {/* Main column. A plain block (not a flex column) so each page's
          `max-w-* mx-auto` container fills the width instead of shrink-wrapping. */}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-200 bg-white/90 px-3 py-2 backdrop-blur sm:hidden">
          <Link href="/dashboard" aria-label="HTP42 home" className="flex h-10 items-center px-1">
            <Image src="/htp42-mark.png" alt="HTP42" width={580} height={326} className="h-5 w-auto" priority />
          </Link>
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => setPalette(true)}
            aria-label="Search"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
          >
            <SearchIcon />
          </button>
        </header>
        {children}
      </div>

      {/* Phones: the main places sit under the thumb; Menu opens everything else. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
      >
        <ul className="flex">
          {mainItems
            .filter((i) => i.href !== "/tasks" && i.href !== "/profile")
            .map((i) => {
              const active = !drawer && i.match(pathname);
              return (
                <li key={i.href} className="min-w-0 flex-1">
                  <Link
                    href={i.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium [&>svg]:h-5 [&>svg]:w-5 ${
                      active ? "text-brand-700" : "text-slate-500"
                    }`}
                  >
                    {i.icon}
                    <span className="max-w-full truncate px-1">{i.label}</span>
                  </Link>
                </li>
              );
            })}
          <li className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open menu"
              aria-expanded={drawer}
              className={`flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                drawer || !mainItems.some((i) => i.href !== "/tasks" && i.href !== "/profile" && i.match(pathname))
                  ? "text-brand-700"
                  : "text-slate-500"
              }`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              </svg>
              <span>Menu</span>
            </button>
          </li>
        </ul>
      </nav>

      {drawer ? (
        <div className="fixed inset-0 z-50 sm:hidden">
          <div className="htp-backdrop-in absolute inset-0 bg-slate-900/40" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[17rem] max-w-[84%] flex-col border-r border-slate-200 bg-slate-50 shadow-xl">
            {sidebar}
          </aside>
        </div>
      ) : null}

      {palette ? <CommandPalette destinations={destinations} onClose={() => setPalette(false)} /> : null}
    </div>
  );
}

function Sidebar({
  session,
  photoUrl,
  admin,
  partnerTier,
  mainItems,
  sections,
  pathname,
  onSearch,
}: {
  session: SessionPayload;
  photoUrl?: string | null;
  admin: boolean;
  partnerTier: boolean;
  mainItems: NavItem[];
  sections: SidebarNavCategory[];
  pathname: string;
  onSearch: () => void;
}) {
  // Accordion: one admin section open at a time. It follows navigation (the
  // section owning the current page opens) and a click on another section
  // swaps to it; clicking the open one closes it.
  const activeKey = sections.find((x) => x.pages.some((p) => pageActive(p, pathname)))?.key ?? null;
  const [openKey, setOpenKey] = useState<string | null>(activeKey);
  useEffect(() => setOpenKey(activeKey), [activeKey]);

  return (
    <>
      <div className="flex items-center px-4 pb-2 pt-4">
        <Link href="/dashboard" aria-label="HTP42 home" className="flex items-center gap-2">
          <Image src="/htp42-mark.png" alt="" width={580} height={326} className="h-5 w-auto" priority />
          <span className="text-xs font-semibold tracking-tight text-slate-900">HTP42</span>
        </Link>
      </div>

      <div className="px-2.5 pb-2">
        <button
          type="button"
          onClick={onSearch}
          className="flex w-full items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-left text-xs text-slate-400 shadow-[0_1px_0_rgba(15,23,42,0.02)] transition-colors hover:border-slate-300 hover:text-slate-600"
        >
          <SearchIcon />
          <span className="flex-1">Jump to…</span>
          <kbd className="rounded border border-slate-200 bg-slate-50 px-1 text-[11px] font-medium text-slate-400">⌘K</kbd>
        </button>
      </div>

      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2.5 pb-3">
        <div className="flex flex-col gap-px">
          {mainItems.map((item) => {
            const active = item.match(pathname);
            const parts = item.href === "/partner" ? PARTNER_PARTS : null;
            return (
              <div key={item.href}>
                <NavRow href={parts ? parts[0].href : item.href} icon={item.icon} active={active && !parts}>
                  <span className={parts && active ? "text-slate-900" : undefined}>{item.label}</span>
                </NavRow>
                {parts && active ? (
                  <div className="mb-1 ml-[15px] flex flex-col gap-px border-l border-slate-200 pl-[9px]">
                    {parts.map((p) => (
                      <SubLink key={p.href} href={p.href} active={under(p.href)(pathname)}>
                        {p.label}
                      </SubLink>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {sections.length > 0 ? (
          <>
            <div className="mb-1 mt-5 px-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              Admin
            </div>
            <div className="flex flex-col gap-px">
              {sections.map((s) => {
                const open = openKey === s.key;
                return (
                  <div key={s.key}>
                    <button
                      type="button"
                      onClick={() => setOpenKey(open ? null : s.key)}
                      aria-expanded={open}
                      className="group flex w-full items-center gap-2 rounded-md px-2 py-[5px] text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200/50"
                    >
                      <span className="text-slate-400 group-hover:text-slate-600 [&>svg]:h-[15px] [&>svg]:w-[15px]">
                        {SECTION_ICONS[s.key]}
                      </span>
                      <span className="flex-1 truncate">{s.label}</span>
                      <svg viewBox="0 0 16 16" width="10" height="10" className={`text-slate-400 transition-transform ${open ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                        <path d="M6 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                    {open ? (
                      <div className="mb-1 ml-[15px] flex flex-col gap-px border-l border-slate-200 pl-[9px]">
                        {s.pages.map((p) => (
                          <SubLink key={p.key} href={p.href} active={pageActive(p, pathname)}>
                            {p.label}
                          </SubLink>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </>
        ) : null}
      </nav>

      <AccountMenu session={session} photoUrl={photoUrl} admin={admin} partnerTier={partnerTier} />
    </>
  );
}

function SubLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-md px-2 py-[5px] text-xs transition-colors ${
        active
          ? "bg-white font-medium text-slate-900 shadow-[0_0_0_1px_rgba(15,23,42,0.08)]"
          : "text-slate-600 hover:bg-slate-200/50 hover:text-slate-900"
      }`}
    >
      {children}
    </Link>
  );
}

function NavRow({ href, icon, active, children }: { href: string; icon: React.ReactNode; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`group flex items-center gap-2 rounded-md px-2 py-[5px] text-xs font-medium transition-colors ${
        active
          ? "bg-white text-slate-900 shadow-[0_0_0_1px_rgba(15,23,42,0.08)]"
          : "text-slate-700 hover:bg-slate-200/50"
      }`}
    >
      <span className={`[&>svg]:h-[15px] [&>svg]:w-[15px] ${active ? "text-brand-600" : "text-slate-400 group-hover:text-slate-600"}`}>
        {icon}
      </span>
      {children}
    </Link>
  );
}

// Account row pinned to the bottom; opens a small menu (profile, admin tools,
// sign out) so the footer stays one quiet line.
function AccountMenu({ session, photoUrl, admin, partnerTier }: { session: SessionPayload; photoUrl?: string | null; admin: boolean; partnerTier: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div ref={ref} className="relative border-t border-slate-200 p-2">
      {open ? (
        <div className="htp-panel-in absolute bottom-full left-2 right-2 z-40 mb-1 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
          {partnerTier ? (
            <Link href="/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-100">
              <span className="text-slate-400 [&>svg]:h-3.5 [&>svg]:w-3.5"><UserIcon /></span>
              My profile
            </Link>
          ) : null}
          {admin ? (
            <>
              <ReportIssueButton variant="menu" />
              <DemoModeToggle variant="menu" />
            </>
          ) : null}
          <div className="my-1 border-t border-slate-100" />
          <form action="/api/auth/signout" method="post">
            <button type="submit" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="text-slate-400" aria-hidden>
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Sign out
            </button>
          </form>
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-slate-200/50"
      >
        <Avatar photoUrl={photoUrl} session={session} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium text-slate-900">{session.fullName || session.email}</span>
          <span className="block truncate text-[11px] text-slate-500">{session.role || "Member"}</span>
        </span>
        <svg viewBox="0 0 16 16" width="12" height="12" className="shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <path d="M5 6l3-3 3 3M5 10l3 3 3-3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

type Destination = { href: string; label: string; group: string };

// ⌘K quick-jump: type to filter every page you can reach, ↑↓ + Enter to go.
function CommandPalette({ destinations, onClose }: { destinations: Destination[]; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return destinations;
    return destinations.filter((d) => `${d.label} ${d.group}`.toLowerCase().includes(needle));
  }, [q, destinations]);
  useEffect(() => setIndex(0), [q]);

  function go(d: Destination | undefined) {
    if (!d) return;
    onClose();
    router.push(d.href);
  }
  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[index]);
    } else if (e.key === "Escape") {
      onClose();
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[14vh]">
      <div className="htp-backdrop-in absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <div role="dialog" aria-label="Jump to a page" className="htp-panel-in relative w-full max-w-md overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-2 border-b border-slate-100 px-3">
          <span className="text-slate-400"><SearchIcon /></span>
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Jump to a page…"
            className="w-full border-0 bg-transparent py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0"
          />
          <kbd className="rounded border border-slate-200 px-1 text-[11px] text-slate-400">esc</kbd>
        </div>
        <ul className="max-h-72 overflow-y-auto p-1">
          {results.length === 0 ? (
            <li className="px-3 py-6 text-center text-xs text-slate-400">No page matches “{q}”.</li>
          ) : (
            results.map((d, i) => (
              <li key={d.href}>
                <button
                  type="button"
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => go(d)}
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs ${
                    i === index ? "bg-slate-100 text-slate-900" : "text-slate-700"
                  }`}
                >
                  <span>{d.label}</span>
                  <span className="text-[11px] text-slate-400">{d.group}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}

function Avatar({ photoUrl, session }: { photoUrl?: string | null; session: SessionPayload }) {
  const effective = photoUrl ?? session.photoUrl ?? null;
  return (
    <span className="relative inline-flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-100 text-[11px] font-semibold text-brand-800">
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
const ip = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
function SearchIcon() { return <svg {...ip} width={14} height={14}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>; }
function HomeIcon() { return <svg {...ip}><path d="M4 10.5 12 4l8 6.5" /><path d="M6 9.5V20h12V9.5" /></svg>; }
function FolderIcon() { return <svg {...ip}><path d="M3 7a1 1 0 0 1 1-1h4.5l2 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /></svg>; }
function SparkIcon() { return <svg {...ip}><path d="M12 3.5l2.3 5.2 5.7.6-4.3 3.8 1.3 5.6-5-3-5 3 1.3-5.6-4.3-3.8 5.7-.6z" /></svg>; }
function TasksIcon() { return <svg {...ip}><rect x="4" y="4" width="16" height="16" rx="2.5" /><path d="M8.5 12l2.4 2.4 4.6-5" /></svg>; }
function UserIcon() { return <svg {...ip}><circle cx="12" cy="8" r="3.2" /><path d="M5.5 19c1-3.1 3.6-4.6 6.5-4.6s5.5 1.5 6.5 4.6" /></svg>; }
function HandshakeIcon() { return <svg {...ip}><path d="M12 6.5 9.5 4.8a2 2 0 0 0-2.2 0L3 7.5v7l2 1.2" /><path d="m12 6.5 2.5-1.7a2 2 0 0 1 2.2 0L21 7.5v7l-6.8 4.6a2 2 0 0 1-2.4-.1L7 15.5" /><path d="m12 6.5-3 3a1.6 1.6 0 0 0 2.3 2.3L13 10l4 4" /></svg>; }
function PeopleIcon() { return <svg {...ip}><circle cx="9" cy="8" r="3" /><path d="M3.5 19c.8-2.8 3-4.2 5.5-4.2s4.7 1.4 5.5 4.2" /><path d="M16 5.5a2.6 2.6 0 0 1 0 5M17.5 19c-.3-1.6-1-2.9-2-3.7" /></svg>; }
function BriefcaseIcon() { return <svg {...ip}><rect x="3.5" y="7.5" width="17" height="11.5" rx="2" /><path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5M3.5 12.5h17" /></svg>; }
function ChartIcon() { return <svg {...ip}><path d="M4 19.5h16M7 16v-4M12 16V7M17 16v-6.5" /></svg>; }
function ScaleIcon() { return <svg {...ip}><path d="M12 4v16M7.5 20h9M5 7h14M5 7l-2 5.5a2.6 2.6 0 0 0 4 0zM19 7l-2 5.5a2.6 2.6 0 0 0 4 0z" /></svg>; }
function GearIcon() { return <svg {...ip}><circle cx="12" cy="12" r="2.8" /><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" /></svg>; }
