"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/form-controls";
import { ConfirmDialog } from "@/components/modal";
import { AllocationEditor, eur, type PersonOpt } from "@/components/retribution/allocation-editor";
import {
  allocationError,
  computeProject,
  feePerDay,
  HTP42,
  SHARE_HELP,
  SHARE_LABELS,
  shareKeysFor,
  SPLITS,
  toExpertInputs,
  UNASSIGNED,
  type Allocation,
  type ShareKey,
} from "@/lib/retribution-model";
import type { ProjectView } from "@/lib/retribution-server";
import type { Department } from "@/lib/retribution-store";

const card = "rounded-lg border border-slate-200 bg-white";
const label = "text-[11px] font-medium uppercase tracking-wide text-slate-500";
const num = (n: number, d = 1) => n.toLocaleString("en-US", { maximumFractionDigits: d });

export function ProjectSetupClient({
  project,
  people,
  departments,
  clientOwnerId,
  canEdit,
}: {
  project: ProjectView;
  people: PersonOpt[];
  departments: Department[];
  clientOwnerId: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const kind = project.kind;
  const keys = kind ? shareKeysFor(kind) : [];
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Unknown";

  const [departmentId, setDepartmentId] = useState(project.setup.departmentId ?? "");
  const ownerFor = (depId: string) => departments.find((d) => d.id === depId)?.ownerId || clientOwnerId || "";

  const [shares, setShares] = useState<Record<ShareKey, Allocation[]>>(() => {
    const s = project.setup.shares;
    const relationship = s.relationship?.length
      ? s.relationship
      : // First set-up: the relationship owner comes from the client or department.
        project.defaultRelationshipOwnerId && !project.configured
        ? [{ memberId: project.defaultRelationshipOwnerId, pct: 100 }]
        : [];
    return { selling: s.selling ?? [], relationship, delivery: s.delivery ?? [], sourcing: s.sourcing ?? [] };
  });
  const [sourcingBy, setSourcingBy] = useState<Record<string, Allocation[]>>(project.setup.sourcingByStaffing ?? {});
  // Client day rates as typed (project currency). Starts from the saved rate.
  // On a first set-up it is pre-filled with the member's HTP42 rate, so the
  // projected margin shows straight away; nothing is stored until Save.
  const [rates, setRates] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      project.experts.map((e) => [
        e.staffingId,
        e.clientRate != null
          ? String(e.clientRate)
          : !project.configured && e.suggestedClientRate != null
            ? String(e.suggestedClientRate)
            : "",
      ]),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const touch = () => setSaved(false);

  const experts = useMemo(
    () =>
      project.experts.map((e) => {
        const typed = Number(rates[e.staffingId]);
        return { ...e, clientRate: rates[e.staffingId] !== "" && Number.isFinite(typed) && typed > 0 ? typed : null };
      }),
    [project.experts, rates],
  );

  const result = useMemo(
    () =>
      kind
        ? computeProject(
            { kind, contractEur: project.contractEur, experts: toExpertInputs(experts, project.fxToEur) },
            { departmentId, shares, sourcingByStaffing: sourcingBy },
          )
        : null,
    [kind, project.contractEur, project.fxToEur, experts, departmentId, shares, sourcingBy],
  );

  const problems = [
    ...keys.map((k) => allocationError(shares[k])).filter(Boolean),
    ...Object.values(sourcingBy).map((a) => allocationError(a)).filter(Boolean),
  ];

  async function post(body: unknown) {
    const res = await fetch("/api/admin/retribution", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Save failed.");
  }

  async function save() {
    setError(null);
    if (problems.length) return setError(String(problems[0]));
    setSaving(true);
    try {
      const clean = (a: Allocation[]) => a.filter((x) => x.memberId && x.pct > 0);
      await post({
        action: "project",
        projectId: project.id,
        departmentId,
        shares: Object.fromEntries((["selling", "relationship", "delivery", "sourcing"] as ShareKey[]).map((k) => [k, clean(shares[k])])),
        sourcingByStaffing: Object.fromEntries(Object.entries(sourcingBy).map(([k, v]) => [k, clean(v)]).filter(([, v]) => (v as Allocation[]).length)),
        clientRates: Object.fromEntries(experts.filter((e) => e.clientRate != null).map((e) => [e.staffingId, e.clientRate])),
      });
      setSaved(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function clear() {
    setSaving(true);
    try {
      await post({ action: "project-clear", projectId: project.id });
      router.push("/admin/retribution");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove the set-up.");
      setSaving(false);
      setConfirmClear(false);
    }
  }

  const header = (
    <div className="mb-4">
      <Link href="/admin/retribution" className="text-xs text-slate-500 hover:text-slate-800">← Retribution</Link>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-lg font-semibold tracking-tight text-slate-900">{project.name || project.code}</h1>
        <span className="font-mono text-xs text-slate-500">{project.code}</span>
        <span className="text-xs text-slate-500">
          {[project.clientName, project.type || "No type", project.status].filter(Boolean).join(" · ")}
        </span>
      </div>
    </div>
  );

  if (!kind || !result) {
    return (
      <>
        {header}
        <div className={`${card} p-6 text-sm text-slate-600`}>
          This project has no type yet. Set it to <strong>Time &amp; Material</strong> or <strong>Fixed Price</strong> on the
          Projects page first: the type decides how the margin is split.
        </div>
      </>
    );
  }

  const split = SPLITS[kind];
  const rows: { name: string; projected: number; earned: number; strong?: boolean; sign?: string; hint?: string }[] = [
    {
      name: kind === "tm" ? "Client price" : "Contract price",
      projected: result.projected.price,
      earned: result.earned.price,
      hint: kind === "tm" ? "Client day rate × days, per expert." : "Earned in proportion to the days worked against the days planned.",
    },
    { name: "Expert cost", projected: result.projected.expertCost, earned: result.earned.expertCost, sign: "−", hint: "Expert day rate × days." },
    { name: "HTP42 fee", projected: result.projected.fee, earned: result.earned.fee, sign: "−", hint: "5% of the expert price, at least €100 per expert day." },
    { name: "Additional margin to split", projected: result.projected.margin, earned: result.earned.margin, strong: true },
  ];

  return (
    <>
      {header}

      {[...result.warnings, ...project.fxWarnings].length ? (
        <ul className="mb-4 space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {[...result.warnings, ...project.fxWarnings].map((w) => (
            <li key={w}>• {w}</li>
          ))}
        </ul>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* ---- The margin ---- */}
        <section className={card}>
          <div className="flex items-baseline justify-between border-b border-slate-200 px-4 py-2.5">
            <h2 className="text-sm font-semibold text-slate-900">Margin</h2>
            <span className="text-[11px] text-slate-500">in EUR</span>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className={label}>
                <th className="px-4 py-2 text-left font-medium" />
                <th className="whitespace-nowrap px-3 py-2 text-right font-medium">Projected</th>
                <th className="whitespace-nowrap px-4 py-2 text-right font-medium">Earned to date</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name} className={`border-t border-slate-100 ${r.strong ? "bg-slate-50/70" : ""}`}>
                  <td className="px-4 py-2">
                    <div className={r.strong ? "font-semibold text-slate-900" : "text-slate-700"}>{r.name}</div>
                    {r.hint ? <div className="text-[11px] text-slate-400">{r.hint}</div> : null}
                  </td>
                  <td className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${r.strong ? "font-semibold" : ""} ${r.strong && r.projected < 0 ? "text-rose-700" : "text-slate-900"}`}>
                    {eur(r.sign ? -r.projected : r.projected)}
                  </td>
                  <td className={`whitespace-nowrap px-4 py-2 text-right tabular-nums ${r.strong ? "font-semibold" : ""} text-slate-600`}>
                    {eur(r.sign ? -r.earned : r.earned)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-slate-100 px-4 py-2 text-[11px] leading-relaxed text-slate-500">
            Projected uses the {num(result.projected.days)} days allocated. Earned uses the {num(result.earned.days)} days on
            approved timesheets.
            {result.projected.entryFee > 0
              ? ` Entry fee to HTP42 (a new expert's first day): ${eur(result.projected.entryFee)}, outside the split.`
              : ""}
          </p>

          {departments.length > 0 ? (
            <div className="border-t border-slate-200 px-4 py-3">
              <label className={label} htmlFor="dep">Client department</label>
              <select
                id="dep"
                value={departmentId}
                disabled={!canEdit}
                onChange={(e) => {
                  const next = e.target.value;
                  // Keep the relationship owner in step while it is still the default.
                  const cur = shares.relationship;
                  if (cur.length === 0 || (cur.length === 1 && cur[0].memberId === ownerFor(departmentId))) {
                    const owner = ownerFor(next);
                    setShares((s) => ({ ...s, relationship: owner ? [{ memberId: owner, pct: 100 }] : cur }));
                  }
                  setDepartmentId(next);
                  touch();
                }}
                className="mt-1 block h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              >
                <option value="">No department (client level)</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}{d.ownerId ? ` · owner ${nameOf(d.ownerId)}` : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </section>

        {/* ---- The shares ---- */}
        <section className={card}>
          <div className="flex items-baseline justify-between border-b border-slate-200 px-4 py-2.5">
            <h2 className="text-sm font-semibold text-slate-900">Who gets what</h2>
            <span className="text-[11px] text-slate-500">
              {kind === "tm" ? "Time & material" : "Fixed price"} · {keys.map((k) => split[k]).join(" / ")}
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {keys.map((k) => {
              const amount = result.projected.shares[k] ?? 0;
              const owner = ownerFor(departmentId);
              return (
                <div key={k} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-sm font-medium text-slate-900">{SHARE_LABELS[k]}</span>
                      <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-slate-600">{split[k]}%</span>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{eur(amount)}</span>
                  </div>
                  <p className="mb-2 mt-0.5 text-[11px] text-slate-500">{SHARE_HELP[k]}</p>
                  <fieldset disabled={!canEdit}>
                    <AllocationEditor
                      value={shares[k]}
                      people={people}
                      amount={k === "sourcing" ? undefined : amount}
                      onChange={(next) => {
                        setShares((s) => ({ ...s, [k]: next }));
                        touch();
                      }}
                    />
                  </fieldset>
                  {k === "relationship" && owner && !shares.relationship.some((a) => a.memberId === owner) ? (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => {
                        setShares((s) => ({ ...s, relationship: [{ memberId: owner, pct: 100 }] }));
                        touch();
                      }}
                      className="mt-1 text-[11px] text-slate-500 hover:text-brand-700"
                    >
                      Account owner is {nameOf(owner)} — use them
                    </button>
                  ) : null}
                  {k === "sourcing" ? (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Applies to every expert unless one is set differently below. After an expert&apos;s 12 months, their part goes to HTP42.
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* ---- Experts ---- */}
      <section className={`${card} mt-4 overflow-x-auto`}>
        <div className="border-b border-slate-200 px-4 py-2.5">
          <h2 className="text-sm font-semibold text-slate-900">Experts on this project</h2>
        </div>
        {experts.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-500">Nobody is staffed on this project yet. Add staffing first.</p>
        ) : (
          <table className="w-full min-w-[820px] text-xs">
            <thead>
              <tr className={`${label} bg-slate-50/70`}>
                <th className="px-4 py-2 text-left font-medium">Expert</th>
                <th className="px-3 py-2 text-right font-medium">Expert / day</th>
                <th className="px-3 py-2 text-right font-medium">HTP42 fee / day</th>
                {kind === "tm" ? <th className="px-3 py-2 text-right font-medium">Client / day ({project.currency})</th> : null}
                <th className="px-3 py-2 text-right font-medium">Days planned</th>
                <th className="px-3 py-2 text-right font-medium">Worked</th>
                <th className="px-4 py-2 text-left font-medium">Sourcing</th>
              </tr>
            </thead>
            <tbody>
              {experts.map((e) => {
                const own = sourcingBy[e.staffingId];
                return (
                  <tr key={e.staffingId} className="border-t border-slate-100 align-top">
                    <td className="px-4 py-2">
                      <div className="font-medium text-slate-900 demo-blur">{e.memberName}</div>
                      <div className="text-[11px] text-slate-500">
                        {e.role || "—"}
                        {e.firstEngagement ? " · first engagement" : ""}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700 demo-blur">
                      {e.expertRate != null ? `${num(e.expertRate, 0)} ${e.expertCurrency}` : "—"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-500">{eur(feePerDay(e.expertRateEur))}</td>
                    {kind === "tm" ? (
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={rates[e.staffingId] ?? ""}
                          disabled={!canEdit}
                          placeholder={e.suggestedClientRate != null ? String(e.suggestedClientRate) : "Rate"}
                          onChange={(ev) => {
                            setRates((r) => ({ ...r, [e.staffingId]: ev.target.value }));
                            touch();
                          }}
                          aria-label={`Client day rate for ${e.memberName}`}
                          className="h-7 w-24 rounded-md border border-slate-300 bg-white px-2 text-right text-xs tabular-nums focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                        />
                        {e.clientRate == null && e.suggestedClientRate != null && canEdit ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRates((r) => ({ ...r, [e.staffingId]: String(e.suggestedClientRate) }));
                              touch();
                            }}
                            className="mt-0.5 block w-full text-right text-[11px] text-brand-700 hover:underline"
                          >
                            Use {num(e.suggestedClientRate, 0)}
                          </button>
                        ) : null}
                      </td>
                    ) : null}
                    <td className="px-3 py-2 text-right tabular-nums text-slate-700">{num(e.daysPlanned)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-700">{num(e.daysWorked)}</td>
                    <td className="px-4 py-2">
                      <div className="text-[11px] text-slate-500">
                        {e.sourcingUntil ? `12 months end ${e.sourcingUntil}` : "No start date"}
                        {e.plannedSourcingFraction < 1 ? ` · ${Math.round(e.plannedSourcingFraction * 100)}% of this staffing inside` : ""}
                      </div>
                      {own ? (
                        <fieldset disabled={!canEdit} className="mt-1 max-w-xs">
                          <AllocationEditor
                            value={own}
                            people={people}
                            onChange={(next) => {
                              setSourcingBy((s) => {
                                const copy = { ...s };
                                if (next.length === 0) delete copy[e.staffingId];
                                else copy[e.staffingId] = next;
                                return copy;
                              });
                              touch();
                            }}
                          />
                        </fieldset>
                      ) : canEdit ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSourcingBy((s) => ({ ...s, [e.staffingId]: [{ memberId: "", pct: 100 }] }));
                            touch();
                          }}
                          className="mt-0.5 text-[11px] text-brand-700 hover:underline"
                        >
                          Sourced by someone else
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {/* ---- Result per person ---- */}
      <section className={`${card} mt-4`}>
        <div className="border-b border-slate-200 px-4 py-2.5">
          <h2 className="text-sm font-semibold text-slate-900">Result per person</h2>
        </div>
        <PersonTotals projected={result.projected.lines} earned={result.earned.lines} nameOf={nameOf} fee={[result.projected.fee, result.earned.fee]} entry={[result.projected.entryFee, result.earned.entryFee]} />
      </section>

      {canEdit ? (
        <div className="sticky bottom-0 -mx-4 mt-4 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          <Button tone="primary" onClick={save} disabled={saving}>
            {saving ? "Saving…" : project.configured ? "Save changes" : "Save retribution set-up"}
          </Button>
          {saved ? <span className="text-xs text-emerald-700">Saved.</span> : null}
          {error ? <span className="text-xs text-rose-600">{error}</span> : null}
          <div className="flex-1" />
          {project.configured ? (
            <Button tone="ghost" size="sm" onClick={() => setConfirmClear(true)} disabled={saving}>
              Remove set-up
            </Button>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmClear}
        title="Remove the retribution set-up?"
        message="The shares, client day rates and department for this project are removed. The project itself is untouched."
        confirmLabel="Remove"
        confirmTone="danger"
        busy={saving}
        onCancel={() => setConfirmClear(false)}
        onConfirm={clear}
      />
    </>
  );
}

function PersonTotals({
  projected,
  earned,
  nameOf,
  fee,
  entry,
}: {
  entry: [number, number];
  projected: { share: string; recipient: string; amount: number }[];
  earned: { share: string; recipient: string; amount: number }[];
  nameOf: (id: string) => string;
  fee: [number, number];
}) {
  const map = new Map<string, { roles: Set<string>; projected: number; earned: number }>();
  const add = (list: typeof projected, field: "projected" | "earned") => {
    for (const l of list) {
      const row = map.get(l.recipient) ?? { roles: new Set<string>(), projected: 0, earned: 0 };
      row.roles.add(SHARE_LABELS[l.share as ShareKey] ?? l.share);
      row[field] += l.amount;
      map.set(l.recipient, row);
    }
  };
  add(projected, "projected");
  add(earned, "earned");
  const htp = map.get(HTP42);
  map.delete(HTP42);
  const rows = [...map.entries()].sort((a, b) => b[1].projected - a[1].projected);
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className={`${label} bg-slate-50/70`}>
          <th className="px-4 py-2 text-left font-medium">Person</th>
          <th className="px-3 py-2 text-left font-medium">For</th>
          <th className="px-3 py-2 text-right font-medium">Projected</th>
          <th className="px-4 py-2 text-right font-medium">Earned to date</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr><td colSpan={4} className="px-4 py-5 text-center text-slate-500">Nothing to share out yet.</td></tr>
        ) : null}
        {rows.map(([id, r]) => (
          <tr key={id || "unassigned"} className="border-t border-slate-100">
            <td className={`px-4 py-2 font-medium ${id === UNASSIGNED ? "text-amber-700" : "text-slate-900"}`}>
              {id === UNASSIGNED ? "Not assigned" : nameOf(id)}
            </td>
            <td className="px-3 py-2 text-slate-600">{[...r.roles].join(", ")}</td>
            <td className="px-3 py-2 text-right tabular-nums text-slate-900">{eur(r.projected)}</td>
            <td className="px-4 py-2 text-right tabular-nums text-slate-600">{eur(r.earned)}</td>
          </tr>
        ))}
        <tr className="border-t border-slate-200 bg-slate-50/70">
          <td className="px-4 py-2 font-medium text-slate-900">HTP42</td>
          <td className="px-3 py-2 text-slate-600">
            Fee{htp ? " + sourcing after 12 months" : ""}{entry[0] > 0 ? " + entry fee" : ""}
          </td>
          <td className="px-3 py-2 text-right tabular-nums text-slate-900">{eur(fee[0] + (htp?.projected ?? 0) + entry[0])}</td>
          <td className="px-4 py-2 text-right tabular-nums text-slate-600">{eur(fee[1] + (htp?.earned ?? 0) + entry[1])}</td>
        </tr>
      </tbody>
    </table>
  );
}
