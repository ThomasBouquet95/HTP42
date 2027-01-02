import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import {
  getMemberById,
  getTimesheetsForMember,
  listInvoicesForMember,
  listMyProjects,
  listProjects,
  type InvoiceStatus,
  type MemberInvoiceRecord,
  type MyProjectRecord,
} from "@/lib/airtable";
import { isFounderEarningsUser, listFounderEarnings } from "@/lib/founder-earnings";
import { thisMondayIso } from "@/lib/dates";
import { rollupEarnings } from "@/lib/earnings";
import { StatusPill } from "@/components/badge";
import { liveAnnouncements, type Announcement } from "@/lib/announcement-rules";
import { listAnnouncements } from "@/lib/announcements";
import { autoWeeks, effectiveWeeks, parseStoredWeeks, upcomingMondays } from "@/lib/availability-weeks";
import { EarningsChart } from "./earnings-chart";
import { AnnouncementsCard } from "./announcements-card";
import { AvailabilityCard } from "./availability-card";

export const dynamic = "force-dynamic";

const HOURS_PER_DAY = 8;

export default async function DashboardHomePage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [projects, timesheets, invoices, allProjects, me, allAnnouncements] = await Promise.all([
    listMyProjects(session.sub, session.memberCode),
    getTimesheetsForMember(session.memberCode),
    listInvoicesForMember(session.sub),
    listProjects(),
    getMemberById(session.sub),
    // The home page must never fail because the announcements could not be read.
    listAnnouncements().catch((e): Announcement[] => {
      console.error("Home: could not load announcements:", e);
      return [];
    }),
  ]);
  const parisToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const announcements = liveAnnouncements(allAnnouncements, parisToday);

  // The coming weeks: guessed from the staffings, then whatever the member
  // changed. Only what they reported themselves is used (values the team
  // entered about them stay with the team).
  const selfReported = !!me?.availabilitySelfReported;
  const mondays = upcomingMondays(parisToday);
  const weeks = effectiveWeeks(
    mondays,
    autoWeeks(mondays, projects.flatMap((p) => p.staffings)),
    selfReported ? parseStoredWeeks(me?.availabilityWeeks ?? "").overrides : {},
  );

  const monday = thisMondayIso();
  const monthPrefix = new Date().toISOString().slice(0, 7);
  let hoursThisWeek = 0;
  let submittedThisWeek = 0;
  let draftThisWeek = 0;
  let hoursThisMonth = 0;
  for (const t of timesheets) {
    if (t.status === "Deleted") continue;
    if (t.startDate === monday) {
      hoursThisWeek += t.totalHours;
      if (t.status === "Submitted") submittedThisWeek += 1;
      else if (t.status === "Draft") draftThisWeek += 1;
    }
    if (t.startDate?.startsWith(monthPrefix)) {
      hoursThisMonth += t.totalHours;
    }
  }
  const daysThisMonth = hoursThisMonth / HOURS_PER_DAY;

  const activeProjects = projects.filter(
    (p) => p.status === "In Progress" || p.status === "Planned" || p.status === "Not Started",
  );
  const recent: MyProjectRecord[] = [...projects]
    .sort((a, b) => {
      const order: Record<string, number> = {
        "In Progress": 0,
        Planned: 1,
        "Not Started": 1,
        "On Hold": 2,
        Completed: 3,
      };
      return (order[a.status] ?? 99) - (order[b.status] ?? 99);
    })
    .slice(0, 3);

  // FOUNDER-EARNINGS — the founder's own billable work. His member invoices are
  // cancelled (he never charges the company), so his dashboard is driven by the
  // Founder Earnings table — his own recorded work, NOT the client invoices on
  // his projects (those projects are mostly delivered by network consultants, so
  // their revenue isn't his). Paid/pending status is captured per row.
  let earningsInvoices: MemberInvoiceRecord[] = invoices;
  if (isFounderEarningsUser(session)) {
    const fe = (await listFounderEarnings()).filter((e) => e.memberCode === session.memberCode);
    earningsInvoices = fe.map((e) => {
      const m = e.comment.match(/member invoice .+? \(([^)]+)\)/);
      const status: InvoiceStatus = m?.[1] === "To be paid" ? "To be paid" : "Paid";
      return {
        id: e.id,
        invoiceCode: "",
        memberRecordId: session.sub,
        memberCode: e.memberCode,
        memberName: e.memberName,
        staffingRecordId: "",
        staffingCode: "",
        projectRecordId: "",
        projectCode: e.projectCode,
        projectName: e.projectCode,
        pdf: null,
        submissionDate: (e.submittedAt || "").slice(0, 10) || null,
        amount: e.amountEur,
        currency: "EUR",
        status,
        comment: "",
        coveredTimesheetIds: [],
        emailSent: false,
        emailSentAt: null,
        emailError: "",
        extracted: null,
      };
    });
  }

  // Earnings rollup, EUR-converted via each invoice's project FX rate.
  const earnings = rollupEarnings({ invoices: earningsInvoices, projects: allProjects, timesheets });
  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const thisMonthBucket = earnings.months[earnings.months.length - 1];
  const prevMonthBucket = earnings.months[earnings.months.length - 2];
  const thisMonthEur = thisMonthBucket ? thisMonthBucket.paidEur + thisMonthBucket.pendingEur : 0;
  const prevMonthEur = prevMonthBucket ? prevMonthBucket.paidEur + prevMonthBucket.pendingEur : 0;
  const monthDelta = prevMonthEur > 0 ? (thisMonthEur - prevMonthEur) / prevMonthEur : null;

  const firstName = (session.fullName || "").trim().split(/\s+/)[0] || "team";

  const weekState: "submitted" | "draft" | "none" =
    submittedThisWeek > 0 ? "submitted" : hoursThisWeek > 0 ? "draft" : "none";

  const total = earnings.paidLifetimeEur + earnings.pendingLifetimeEur;
  const paidPct = total > 0 ? (earnings.paidLifetimeEur / total) * 100 : 0;
  // Raw per-currency totals, shown only for multi-currency consultants.
  const ccyTotals = new Map<string, number>();
  for (const [c, v] of earnings.paidByCurrency) ccyTotals.set(c, (ccyTotals.get(c) ?? 0) + v);
  for (const [c, v] of earnings.pendingByCurrency) ccyTotals.set(c, (ccyTotals.get(c) ?? 0) + v);
  const ccyEntries = [...ccyTotals.entries()].sort((x, y) => y[1] - x[1]);
  const streak = earnings.submissionStreakWeeks;

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Header: greeting on the left, the one thing to do this week on the right. */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">Welcome back, {firstName}</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {activeProjects.length} active project{activeProjects.length === 1 ? "" : "s"} ·{" "}
            {hoursThisWeek.toFixed(1)} h logged this week
          </p>
        </div>
        <WeekAction state={weekState} hoursThisWeek={hoursThisWeek} draftThisWeek={draftThisWeek} />
      </div>

      {/* From the team on the left, back to the team on the right. */}
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {/* Only what the card shows crosses to the browser (not who wrote it). */}
        <AnnouncementsCard
          items={announcements.map(({ id, title, body, createdAt }) => ({ id, title, body, createdAt }))}
          today={parisToday}
        />
        {/* Only what the member reported themselves is shown back; values the
            team entered about them stay with the team. */}
        <AvailabilityCard
          initialWeeks={weeks}
          initialNote={selfReported ? me?.availability ?? "" : ""}
          initialUpdatedOn={selfReported ? me?.lastAvailabilityCheck ?? "" : ""}
        />
      </div>

      {/* Until the user has rated their skills, one line invites them to. */}
      {me && !me.skillRatings ? (
        <Link
          href="/skills"
          className="mt-3 flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50/60 px-4 py-2 text-xs text-slate-700 transition-colors hover:bg-brand-50"
        >
          <span className="min-w-0 flex-1">
            <span className="font-semibold text-slate-900">Tell us your roles and skills.</span> Pick your roles and rate your skills once, so we can match you to the right missions.
          </span>
          <span className="shrink-0 font-medium text-brand-700">Rate my skills →</span>
        </Link>
      ) : null}

      {/* Earnings: lifetime total next to this month, one hairline frame. */}
      <section className="mt-3 grid overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 p-5">
          <Label>Total earned with HTP42</Label>
          <div className="mt-1.5 text-[34px] font-semibold leading-none tracking-tight tabular-nums text-slate-900">
            {formatEur(earnings.lifetimeEur)}
          </div>
          {total > 0 ? (
            <>
              <div className="mt-4 flex h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="bg-brand-600" style={{ width: `${paidPct}%` }} />
                <div className="bg-brand-200" style={{ width: `${100 - paidPct}%` }} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />
                  <span className="font-medium tabular-nums text-slate-800">{formatEur(earnings.paidLifetimeEur)}</span> paid
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-200" />
                  <span className="font-medium tabular-nums text-slate-800">{formatEur(earnings.pendingLifetimeEur)}</span> pending
                </span>
                {ccyEntries.length > 1 ? (
                  <span className="text-slate-400">
                    {ccyEntries.map(([c, v]) => `${v.toLocaleString("en-US", { maximumFractionDigits: 0 })} ${c}`).join(" · ")}
                  </span>
                ) : null}
              </div>
            </>
          ) : (
            <p className="mt-3 text-xs text-slate-500">Your earnings appear here once your first invoice is raised.</p>
          )}
        </div>
        <div className="min-w-0 border-t border-slate-200 p-5 lg:border-l lg:border-t-0">
          <div className="flex items-center justify-between gap-3">
            <Label>This month</Label>
            {monthDelta != null ? (
              <span className={`text-xs font-medium tabular-nums ${monthDelta >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                {monthDelta >= 0 ? "+" : "−"}
                {Math.abs(monthDelta * 100).toFixed(0)}% vs last month
              </span>
            ) : null}
          </div>
          <div className="mt-1.5 text-2xl font-semibold leading-none tracking-tight tabular-nums text-slate-900">
            {formatEur(thisMonthEur)}
          </div>
          <div className="mt-4">
            <Sparkline months={earnings.months} />
          </div>
        </div>
      </section>

      {/* Key figures: one frame, hairline dividers, no decoration. */}
      <section className="mt-3 grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid-cols-4">
        <Stat
          label="Submission streak"
          value={streak > 0 ? `${streak} week${streak === 1 ? "" : "s"}` : "—"}
          sub={streak > 0 ? "Submit weekly to keep it" : "Starts with this week's timesheet"}
        />
        <Stat label="Days billed this year" value={earnings.daysBilledYtd.toFixed(1)} sub={`${daysThisMonth.toFixed(1)} this month`} />
        <Stat
          label="Best month"
          value={earnings.best ? formatEur(earnings.best.eur) : "—"}
          sub={earnings.best ? earnings.best.label : "After your first invoice"}
        />
        <Stat
          label="Months active"
          value={String(earnings.monthsActive)}
          sub={`${projects.length} project${projects.length === 1 ? "" : "s"} so far`}
        />
      </section>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.6fr_1fr]">
        {/* Earnings chart */}
        <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xs font-semibold text-slate-900">Earnings, last 12 months</h2>
            <span className="text-[11px] text-slate-400">Paid + pending, in EUR</span>
          </div>
          <div className="mt-3">
            <EarningsChart months={earnings.months} current={currentMonthKey} />
          </div>
        </section>

        {/* Projects */}
        <section className="min-w-0 rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 pb-2 pt-5">
            <h2 className="text-xs font-semibold text-slate-900">Your projects</h2>
            <Link href="/timesheets/projects" className="text-xs font-medium text-brand-700 hover:underline">
              View all
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="px-5 pb-5 text-xs leading-relaxed text-slate-500">
              No active staffing yet. Once you are staffed on a project it shows here with your allocated days.
            </p>
          ) : (
            <ul>
              {recent.map((p) => {
                const allocHours = p.daysAllocatedTotal * HOURS_PER_DAY;
                const pct = allocHours > 0 ? Math.min(100, (p.hoursActualTotal / allocHours) * 100) : 0;
                const over = p.hoursActualTotal > allocHours && allocHours > 0;
                return (
                  <li key={p.projectCode} className="border-t border-slate-100 px-5 py-3">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-900">{p.projectName || p.projectCode}</span>
                      {p.status ? <StatusPill status={p.status} className="shrink-0" /> : null}
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-400">{p.projectCode}</span>
                      {allocHours > 0 ? (
                        <>
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div className={`h-full ${over ? "bg-amber-500" : "bg-brand-600"}`} style={{ width: `${Math.max(2, pct)}%` }} />
                          </div>
                          <span className="whitespace-nowrap text-[11px] tabular-nums text-slate-500">
                            {p.daysActualTotal.toFixed(1)} / {p.daysAllocatedTotal.toFixed(1)} d
                          </span>
                        </>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{children}</div>;
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="border-slate-200 p-5 [&:nth-child(even)]:border-l [&:nth-child(n+3)]:border-t lg:[&:nth-child(n+2)]:border-l lg:[&:nth-child(n+3)]:border-t-0">
      <Label>{label}</Label>
      <div className="mt-1.5 text-xl font-semibold leading-none tracking-tight tabular-nums text-slate-900">{value}</div>
      <div className="mt-1.5 text-xs text-slate-500">{sub}</div>
    </div>
  );
}

// The single most important weekly action, as one button with its status
// beside it: log and submit this week's timesheet.
function WeekAction({
  state,
  hoursThisWeek,
  draftThisWeek,
}: {
  state: "submitted" | "draft" | "none";
  hoursThisWeek: number;
  draftThisWeek: number;
}) {
  if (state === "submitted") {
    return (
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700">
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          This week is submitted
        </span>
        <Link href="/timesheets/mine" className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50">
          View timesheets
        </Link>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3">
      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
        <span className={`h-1.5 w-1.5 rounded-full ${state === "draft" ? "bg-amber-500" : "bg-slate-300"}`} />
        {state === "draft"
          ? `${hoursThisWeek.toFixed(1)} h in draft${draftThisWeek > 0 ? ` · ${draftThisWeek} to submit` : ""}`
          : "Nothing logged this week"}
      </span>
      <Link href="/timesheets/mine" className="rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700">
        {state === "draft" ? "Review and submit" : "Log this week"}
      </Link>
    </div>
  );
}

// Compact trend of monthly earnings (paid + pending, EUR), server-rendered.
function Sparkline({ months }: { months: { paidEur: number; pendingEur: number }[] }) {
  const vals = months.map((m) => m.paidEur + m.pendingEur);
  if (vals.length === 0) return <div className="h-12" aria-hidden />;
  const w = 240;
  const h = 48;
  const pad = 4;
  const max = Math.max(1, ...vals);
  const n = vals.length;
  const step = n > 1 ? w / (n - 1) : 0;
  const pts = vals.map((v, i) => [n > 1 ? i * step : w / 2, h - pad - (v / max) * (h - pad * 2)] as const);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-12 w-full" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="htp42-spark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E91F9" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#1E91F9" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={`0,${h} ${line} ${w},${h}`} fill="url(#htp42-spark)" />
        <polyline points={line} fill="none" stroke="#1E91F9" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-slate-400">
        <span>12 months ago</span>
        <span>Now</span>
      </div>
    </>
  );
}

function formatEur(v: number): string {
  return `${Math.round(v).toLocaleString("en-US")} €`;
}
