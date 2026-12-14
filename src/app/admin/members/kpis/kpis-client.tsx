"use client";

import { useState } from "react";
import Link from "next/link";
import { DataTable, Td, Th, Tr } from "@/components/data-table";
import { TIERS, type NetworkKpis, type Tier } from "@/lib/network-kpis";

// Tiers are an ordered scale (Guest → Platinum), so they share one hue and get
// darker as the tier rises; the order reads from the colour alone. The ramp was
// checked for even lightness steps and for contrast against the white surface.
const TIER_COLOR: Record<Tier, string> = {
  Platinum: "#0a3f78",
  Gold: "#125fae",
  Silver: "#1e82e0",
  Bronze: "#4a9ff0",
  Guest: "#7fbcf7",
};
// Bottom of the stack first: the highest tier sits on the baseline.
const STACK: Tier[] = [...TIERS];

const eur = (n: number) => `${n < 0 ? "−" : ""}€${Math.abs(Math.round(n)).toLocaleString("en-US")}`;
const card = "rounded-lg border border-slate-200 bg-white";
const kicker = "text-[11px] font-medium uppercase tracking-wide text-slate-500";

export function NetworkKpisView({ kpis }: { kpis: NetworkKpis }) {
  const { daily, money } = kpis;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-slate-900">Network KPIs</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">
          <strong className="font-semibold text-slate-900">{kpis.activeThisMonth}</strong> network members are on client
          missions in {kpis.monthLabel}, out of {kpis.networkSize} active in the network. Time &amp; material staffing earns
          HTP42 <strong className="font-semibold text-slate-900">{eur(daily.marginPerDay)}</strong> per working day, and
          the result for {kpis.year} so far is{" "}
          <strong className="font-semibold text-slate-900">{eur(money.overall)}</strong>.
        </p>
      </div>

      {/* ---- Network ---- */}
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className={`${card} flex flex-col justify-between p-5`}>
          <div>
            <div className={kicker}>On client missions · {kpis.monthLabel}</div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-4xl font-semibold tabular-nums tracking-tight text-slate-900">{kpis.activeThisMonth}</span>
              <span className="text-sm text-slate-500">of {kpis.networkSize} members</span>
            </div>
          </div>
          <div className="mt-4">
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-brand-600"
                style={{ width: `${kpis.networkSize ? Math.min(100, (kpis.activeThisMonth / kpis.networkSize) * 100) : 0}%` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
              <span>
                {kpis.networkSize ? Math.round((kpis.activeThisMonth / kpis.networkSize) * 100) : 0}% staffed
              </span>
              <Link href="/admin/members" className="hover:text-brand-700">
                {kpis.bench} on the bench →
              </Link>
            </div>
          </div>
        </div>

        <div className={`${card} p-5`}>
          <div className={kicker}>By tier · members on client missions this month</div>
          <TierBar tiers={kpis.tierNow} total={kpis.activeThisMonth} />
        </div>
      </section>

      {/* ---- Money ---- */}
      <section className="grid divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <Stat
          label="Daily T&M benefit · today"
          value={eur(daily.marginPerDay)}
          sub={`Billed minus cost over ${daily.staffings} active T&M staffing${daily.staffings === 1 ? "" : "s"} (${daily.members} member${daily.members === 1 ? "" : "s"})`}
          note={[
            daily.estimated ? `${daily.estimated} rate${daily.estimated === 1 ? "" : "s"} estimated` : "",
            daily.unpriced ? `${daily.unpriced} not priced` : "",
          ].filter(Boolean).join(" · ")}
          warn={daily.unpriced > 0}
        />
        <Stat label={`T&M margin · ${kpis.year} to date`} value={eur(money.tmMargin)} sub="Client invoices minus member invoices on T&M projects" />
        <Stat
          label={`Overall result · ${kpis.year} to date`}
          value={eur(money.overall)}
          sub={`${eur(money.inflows)} in, ${eur(money.outflows)} out, by invoice date`}
          negative={money.overall < 0}
        />
        <Stat label={`Revenue invoiced · ${kpis.year} to date`} value={eur(money.revenue)} sub="Client invoices (inflows)" />
      </section>

      <MonthlyChart kpis={kpis} />

      {/* ---- Where the daily benefit comes from ---- */}
      <section>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Where the daily T&amp;M benefit comes from</h2>
            <p className="text-xs text-slate-500">
              Time &amp; material staffings running today: the rate billed to the client minus what the member costs, per day, in EUR.
            </p>
          </div>
          <span className="text-xs tabular-nums text-slate-500">
            Total <strong className="font-semibold text-slate-900">{eur(daily.marginPerDay)}</strong> / day
          </span>
        </div>
        {daily.rows.length === 0 ? (
          <div className={`${card} py-12 text-center text-sm text-slate-500`}>No time &amp; material staffing is running today.</div>
        ) : (
          <DataTable minWidth={760}>
            <thead>
              <tr>
                <Th>Member</Th>
                <Th className="hidden md:table-cell">Tier</Th>
                <Th>Project</Th>
                <Th align="right">Cost / day</Th>
                <Th align="right">Billed / day</Th>
                <Th align="right">HTP42 / day</Th>
                <Th className="hidden lg:table-cell">Billed rate from</Th>
              </tr>
            </thead>
            <tbody>
              {daily.rows.map((r) => {
                const max = Math.max(1, ...daily.rows.map((x) => Math.max(0, x.marginPerDay ?? 0)));
                const share = r.marginPerDay != null && r.marginPerDay > 0 ? (r.marginPerDay / max) * 100 : 0;
                return (
                  <Tr key={r.staffingId}>
                    <Td className="w-full max-w-0">
                      <Link href={`/admin/members/${r.memberId}`} className="block truncate font-medium text-slate-900 hover:text-brand-700 demo-blur">
                        {r.memberName}
                      </Link>
                    </Td>
                    <Td className="hidden whitespace-nowrap md:table-cell">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-sm" style={{ background: TIER_COLOR[r.tier as Tier] ?? "#cbd5e1" }} />
                        {r.tier}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <span className="font-mono text-[11px] text-slate-600" title={r.projectName}>{r.projectCode}</span>
                    </Td>
                    <Td align="right" className="whitespace-nowrap tabular-nums text-slate-600 demo-blur">{eur(r.costPerDay)}</Td>
                    <Td align="right" className="whitespace-nowrap tabular-nums text-slate-600 demo-blur">
                      {r.billedPerDay == null ? "—" : eur(r.billedPerDay)}
                    </Td>
                    <Td align="right" className="whitespace-nowrap">
                      {r.marginPerDay == null ? (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">Not priced</span>
                      ) : (
                        <span className="inline-flex items-center justify-end gap-2">
                          <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 sm:block">
                            <span className="block h-full rounded-full bg-brand-600" style={{ width: `${share}%` }} />
                          </span>
                          <span className={`w-14 text-right font-semibold tabular-nums demo-blur ${r.marginPerDay < 0 ? "text-rose-700" : "text-slate-900"}`}>
                            {eur(r.marginPerDay)}
                          </span>
                        </span>
                      )}
                    </Td>
                    <Td className="hidden whitespace-nowrap text-slate-500 lg:table-cell">{r.source ?? "No rate on file"}</Td>
                  </Tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
          The billed rate comes from the client day rate in the project&apos;s retribution set-up when there is one, then the
          member&apos;s HTP42 rate, then an estimate (project total divided by the days allocated). Internal (INT) projects are
          left out.
        </p>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  note,
  warn,
  negative,
}: {
  label: string;
  value: string;
  sub: string;
  note?: string;
  warn?: boolean;
  negative?: boolean;
}) {
  return (
    <div className="min-w-0 px-5 py-4">
      <div className={kicker}>{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums tracking-tight demo-blur ${negative ? "text-rose-700" : "text-slate-900"}`}>
        {value}
      </div>
      <div className="mt-1 text-[11px] leading-snug text-slate-500">{sub}</div>
      {note ? <div className={`mt-0.5 text-[11px] ${warn ? "text-amber-700" : "text-slate-400"}`}>{note}</div> : null}
    </div>
  );
}

// One bar split by tier, with the count for every tier written out beneath it.
function TierBar({ tiers, total }: { tiers: Record<Tier, number>; total: number }) {
  return (
    <>
      <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100">
        {STACK.filter((t) => tiers[t] > 0).map((t) => (
          <div key={t} title={`${t}: ${tiers[t]}`} style={{ width: `${(tiers[t] / Math.max(1, total)) * 100}%`, background: TIER_COLOR[t] }} />
        ))}
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-x-4 gap-y-3 sm:grid-cols-5">
        {STACK.map((t) => (
          <div key={t} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: TIER_COLOR[t] }} />
              {t}
            </dt>
            <dd className={`mt-0.5 text-xl font-semibold tabular-nums tracking-tight ${tiers[t] ? "text-slate-900" : "text-slate-300"}`}>
              {tiers[t]}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

// Members on client missions per month, stacked by tier. Months after the
// current one come from planned staffing dates and are drawn lighter.
function MonthlyChart({ kpis }: { kpis: NetworkKpis }) {
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const peak = Math.max(1, ...kpis.months.map((m) => m.total));
  const step = peak <= 10 ? 2 : peak <= 25 ? 5 : 10;
  const top = Math.ceil(peak / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const anyFuture = kpis.months.some((m) => m.future);
  const PLOT = 220;

  return (
    <section className={`${card} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Network members on client missions, per month</h2>
          <p className="text-xs text-slate-500">
            Members staffed on a client project during each month of {kpis.year}, by their current tier.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
          {STACK.map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: TIER_COLOR[t] }} />
              {t}
            </span>
          ))}
          <button
            type="button"
            onClick={() => setAsTable((v) => !v)}
            className="rounded-md border border-slate-200 px-2 py-0.5 font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900"
          >
            {asTable ? "Show chart" : "Show as table"}
          </button>
        </div>
      </div>

      {asTable ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-500">
                <th className="py-1.5 pr-3 text-left font-medium">Tier</th>
                {kpis.months.map((m) => (
                  <th key={m.month} className="px-1.5 py-1.5 text-right font-medium">{m.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {STACK.map((t) => (
                <tr key={t} className="border-t border-slate-100">
                  <td className="py-1.5 pr-3 text-slate-700">{t}</td>
                  {kpis.months.map((m) => (
                    <td key={m.month} className={`px-1.5 py-1.5 text-right tabular-nums ${m.byTier[t] ? "text-slate-700" : "text-slate-300"}`}>
                      {m.byTier[t]}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t border-slate-200 font-semibold text-slate-900">
                <td className="py-1.5 pr-3">Total</td>
                {kpis.months.map((m) => (
                  <td key={m.month} className="px-1.5 py-1.5 text-right tabular-nums">{m.total}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-5 flex">
          {/* y axis */}
          <div className="relative w-7 shrink-0 text-[11px] tabular-nums text-slate-400" style={{ height: PLOT }}>
            {ticks.map((t) => (
              <span key={t} className="absolute right-1.5 -translate-y-1/2" style={{ top: PLOT - (t / top) * PLOT }}>
                {t}
              </span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            {/* grid */}
            <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: PLOT }}>
              {ticks.map((t) => (
                <div
                  key={t}
                  className={`absolute inset-x-0 border-t ${t === 0 ? "border-slate-300" : "border-slate-100"}`}
                  style={{ top: PLOT - (t / top) * PLOT }}
                />
              ))}
            </div>
            <div className="relative flex gap-1.5 sm:gap-3" onMouseLeave={() => setHover(null)}>
              {kpis.months.map((m, i) => (
                <div
                  key={m.month}
                  className="relative min-w-0 flex-1"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  tabIndex={0}
                  role="img"
                  aria-label={`${m.label}: ${m.total} members${m.future ? " planned" : ""}. ${STACK.filter((t) => m.byTier[t]).map((t) => `${t} ${m.byTier[t]}`).join(", ")}`}
                >
                  <div className={`flex flex-col justify-end rounded-md ${hover === i ? "bg-slate-50" : ""}`} style={{ height: PLOT }}>
                    <div className="mb-1 text-center text-[11px] font-medium tabular-nums text-slate-700">{m.total || ""}</div>
                    <div
                      className={`mx-auto flex w-full max-w-[44px] flex-col-reverse gap-0.5 overflow-hidden rounded-t ${m.future ? "opacity-45" : ""}`}
                      style={{ height: `${(m.total / top) * PLOT}px` }}
                    >
                      {STACK.filter((t) => m.byTier[t] > 0).map((t) => (
                        <div key={t} style={{ flexGrow: m.byTier[t], flexBasis: 0, background: TIER_COLOR[t] }} />
                      ))}
                    </div>
                  </div>
                  <div className={`mt-1.5 text-center text-[11px] ${hover === i ? "font-medium text-slate-900" : "text-slate-500"}`}>{m.label}</div>

                  {hover === i && m.total > 0 ? (
                    <div
                      // Beside the column, inside the plot, so it never covers the
                      // chart title; flips to the left for the last months.
                      className={`pointer-events-none absolute top-2 z-10 w-40 rounded-lg border border-slate-200 bg-white p-2.5 text-xs shadow-lg ${
                        i >= 8 ? "right-full mr-1" : "left-full ml-1"
                      }`}
                    >
                      <div className="mb-1 flex items-baseline justify-between font-medium text-slate-900">
                        <span>
                          {m.label} {kpis.year}
                        </span>
                        <span className="tabular-nums">{m.total}</span>
                      </div>
                      {STACK.filter((t) => m.byTier[t] > 0).map((t) => (
                        <div key={t} className="flex items-center justify-between gap-2 text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-sm" style={{ background: TIER_COLOR[t] }} />
                            {t}
                          </span>
                          <span className="tabular-nums">{m.byTier[t]}</span>
                        </div>
                      ))}
                      {m.future ? <div className="mt-1 text-[11px] text-slate-400">Planned, from staffing dates</div> : null}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {anyFuture && !asTable ? (
        <p className="mt-2 text-[11px] text-slate-400">Lighter bars are months still to come, based on planned staffing dates.</p>
      ) : null}
    </section>
  );
}
