"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Button, FormField, FormTextarea } from "@/components/form-controls";
import { ConfirmDialog, Modal } from "@/components/modal";
import { DataTable, Td, Th, Tr } from "@/components/data-table";
import { SearchInput } from "@/components/search-input";
import { AllocationEditor, eur, type PersonOpt } from "@/components/retribution/allocation-editor";
import {
  allocationError,
  computeReferral,
  HTP42,
  REFERRAL_HELP,
  REFERRAL_LABELS,
  REFERRAL_SPLIT,
  UNASSIGNED,
  type Allocation,
  type ReferralShareKey,
  type Scenario,
} from "@/lib/retribution-model";
import type { ReferralView } from "@/lib/retribution-server";

export type ProjectRow = {
  id: string;
  code: string;
  name: string;
  client: string;
  type: string;
  kind: "tm" | "fixed" | null;
  status: string;
  startDate: string | null;
  configured: boolean;
  warnings: number;
  marginKnown: boolean;
  projected: Scenario | null;
  earned: Scenario | null;
};

type Tab = "projects" | "referrals" | "people";
type Filter = "all" | "set" | "todo";

const frame = "rounded-lg border border-slate-200 bg-white";

export function RetributionOverview({
  projects,
  referrals,
  people,
  canEdit,
}: {
  projects: ProjectRow[];
  referrals: ReferralView[];
  people: PersonOpt[];
  canEdit: boolean;
}) {
  const [tab, setTab] = useState<Tab>("projects");
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Unknown";

  const set = projects.filter((p) => p.configured);
  // Open projects without a set-up: the ones still to do.
  const todo = projects.filter((p) => !p.configured && p.kind && p.status !== "Completed" && p.status !== "Cancelled" && !p.code.toUpperCase().startsWith("INT"));

  const totals = useMemo(() => {
    const sum = (f: (p: ProjectRow) => number) => set.reduce((s, p) => s + f(p), 0);
    const refFee = referrals.reduce((s, r) => s + r.feeEur, 0);
    const refReceived = referrals.reduce((s, r) => s + Math.min(r.receivedEur, r.feeEur || r.receivedEur), 0);
    return {
      marginProjected: sum((p) => p.projected?.pool ?? 0),
      marginEarned: sum((p) => p.earned?.pool ?? 0),
      feeProjected: sum((p) => p.projected?.fee ?? 0),
      feeEarned: sum((p) => p.earned?.fee ?? 0),
      refFee,
      refReceived,
    };
  }, [set, referrals]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .filter((p) => (filter === "set" ? p.configured : filter === "todo" ? todo.includes(p) : true))
      .filter((p) => !q || [p.code, p.name, p.client, p.type].some((v) => v.toLowerCase().includes(q)))
      .sort(
        (a, b) =>
          Number(b.configured) - Number(a.configured) ||
          (b.startDate ?? "").localeCompare(a.startDate ?? "") ||
          b.code.localeCompare(a.code),
      );
  }, [projects, filter, search, todo]);

  return (
    <div className="space-y-4">
      <PageHeader title="Retribution" subtitle="· 2027 incentive model" className="!mb-0" />

      <div className={`${frame} grid divide-y divide-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4`}>
        <Stat label="Margin to split · projected" value={eur(totals.marginProjected)} sub={`${set.length} project${set.length === 1 ? "" : "s"} set up`} />
        <Stat label="Margin to split · earned" value={eur(totals.marginEarned)} sub="On approved timesheet days" />
        <Stat label="HTP42 fee · projected" value={eur(totals.feeProjected)} sub={`${eur(totals.feeEarned)} earned to date`} />
        <Stat label="Referral fees" value={eur(totals.refFee)} sub={`${eur(totals.refReceived)} received · ${referrals.length} agreement${referrals.length === 1 ? "" : "s"}`} />
      </div>

      <div role="tablist" className="flex items-center gap-5 border-b border-slate-200">
        {(
          [
            ["projects", "Projects", projects.length],
            ["referrals", "Referral agreements", referrals.length],
            ["people", "By person", null],
          ] as [Tab, string, number | null][]
        ).map(([key, text, count]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`-mb-px flex items-center gap-1.5 border-b-2 pb-2 text-sm ${tab === key ? "border-brand-600 font-medium text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"}`}
          >
            {text}
            {count != null ? <span className="text-xs font-normal tabular-nums text-slate-400">{count}</span> : null}
          </button>
        ))}
      </div>

      {tab === "projects" ? (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput value={search} onChange={setSearch} placeholder="Search by project, code or client…" className="flex-1" />
            <div className="inline-flex shrink-0 rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  ["all", `All · ${projects.length}`],
                  ["set", `Set up · ${set.length}`],
                  ["todo", `To set up · ${todo.length}`],
                ] as [Filter, string][]
              ).map(([key, text]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`rounded px-2.5 py-1 ${filter === key ? "bg-white font-medium text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <div className={`${frame} py-12 text-center text-sm text-slate-500`}>No projects match.</div>
          ) : (
            <DataTable minWidth={720}>
              <thead>
                <tr>
                  <Th>Project</Th>
                  <Th className="hidden md:table-cell">Client</Th>
                  <Th className="hidden lg:table-cell">Type</Th>
                  <Th align="right">Margin · projected</Th>
                  <Th align="right" className="hidden sm:table-cell">Earned</Th>
                  <Th>Set-up</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <Tr key={p.id}>
                    <Td className="w-full max-w-0">
                      <Link href={`/admin/retribution/${p.id}`} className="block truncate font-medium text-slate-900 hover:text-brand-700">
                        {p.name || p.code}
                      </Link>
                      <span className="block truncate font-mono text-[11px] text-slate-500">{p.code}</span>
                    </Td>
                    <Td className="hidden md:table-cell"><span className="block max-w-[10rem] truncate">{p.client || "—"}</span></Td>
                    <Td className="hidden whitespace-nowrap lg:table-cell">{p.type || "—"}</Td>
                    <Td align="right" className={`whitespace-nowrap tabular-nums ${p.marginKnown && p.projected && p.projected.margin < 0 ? "text-rose-700" : ""}`}>
                      {p.projected && p.marginKnown ? (
                        eur(p.projected.margin)
                      ) : (
                        <span className="text-slate-400" title={p.kind === "tm" ? "Client day rates are not set yet" : "No contract amount or project type"}>—</span>
                      )}
                    </Td>
                    <Td align="right" className="hidden whitespace-nowrap tabular-nums text-slate-500 sm:table-cell">
                      {p.earned && p.marginKnown ? eur(p.earned.pool) : "—"}
                    </Td>
                    <Td className="whitespace-nowrap">
                      {p.configured ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                          Set up{p.warnings ? <span title="Has points to check" className="text-amber-600">•</span> : null}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">Not set up</span>
                      )}
                    </Td>
                    <Td align="right" className="whitespace-nowrap">
                      <Link
                        href={`/admin/retribution/${p.id}`}
                        className={
                          p.configured
                            ? "text-xs font-medium text-slate-600 hover:text-brand-700"
                            : "inline-flex rounded-md bg-brand-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-700"
                        }
                      >
                        {p.configured ? "Open" : "Set up"}
                      </Link>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </DataTable>
          )}
        </>
      ) : tab === "referrals" ? (
        <Referrals referrals={referrals} people={people} nameOf={nameOf} canEdit={canEdit} />
      ) : (
        <ByPerson projects={set} referrals={referrals} nameOf={nameOf} />
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="px-4 py-3">
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-0.5 text-lg font-semibold tabular-nums tracking-tight text-slate-900">{value}</div>
      <div className="text-[11px] text-slate-500">{sub}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// By person: what each partner is due across projects and referrals.
// ---------------------------------------------------------------------------
function ByPerson({ projects, referrals, nameOf }: { projects: ProjectRow[]; referrals: ReferralView[]; nameOf: (id: string) => string }) {
  const rows = useMemo(() => {
    const map = new Map<string, { projected: number; earned: number; items: Set<string> }>();
    const add = (recipient: string, field: "projected" | "earned", amount: number, item: string) => {
      const r = map.get(recipient) ?? { projected: 0, earned: 0, items: new Set<string>() };
      r[field] += amount;
      r.items.add(item);
      map.set(recipient, r);
    };
    for (const p of projects) {
      for (const l of p.projected?.lines ?? []) add(l.recipient, "projected", l.amount, p.id);
      for (const l of p.earned?.lines ?? []) add(l.recipient, "earned", l.amount, p.id);
      add(HTP42, "projected", (p.projected?.fee ?? 0) + (p.projected?.entryFee ?? 0), p.id);
      add(HTP42, "earned", (p.earned?.fee ?? 0) + (p.earned?.entryFee ?? 0), p.id);
    }
    for (const r of referrals) {
      for (const l of r.projected.lines) add(l.recipient, "projected", l.amount, r.id);
      for (const l of r.earned.lines) add(l.recipient, "earned", l.amount, r.id);
      add(HTP42, "projected", r.projected.htp42, r.id);
      add(HTP42, "earned", r.earned.htp42, r.id);
    }
    return [...map.entries()]
      .filter(([, r]) => r.projected !== 0 || r.earned !== 0)
      .sort((a, b) => Number(a[0] === HTP42) - Number(b[0] === HTP42) || b[1].projected - a[1].projected);
  }, [projects, referrals]);

  if (rows.length === 0) {
    return <div className={`${frame} py-12 text-center text-sm text-slate-500`}>Nothing yet. Set up retribution on a project to see who is due what.</div>;
  }
  return (
    <DataTable minWidth={520}>
      <thead>
        <tr>
          <Th>Person</Th>
          <Th align="right">Projects &amp; referrals</Th>
          <Th align="right">Projected</Th>
          <Th align="right">Earned to date</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([id, r]) => (
          <Tr key={id || "unassigned"}>
            <Td className={`font-medium ${id === UNASSIGNED ? "text-amber-700" : "text-slate-900"}`}>
              {id === HTP42 ? "HTP42 (fees, entry fees, sourcing after 12 months)" : id === UNASSIGNED ? "Not assigned" : nameOf(id)}
            </Td>
            <Td align="right" className="tabular-nums">{r.items.size}</Td>
            <Td align="right" className="tabular-nums">{eur(r.projected)}</Td>
            <Td align="right" className="tabular-nums text-slate-500">{eur(r.earned)}</Td>
          </Tr>
        ))}
      </tbody>
    </DataTable>
  );
}

// ---------------------------------------------------------------------------
// Referral agreements
// ---------------------------------------------------------------------------
type ReferralForm = {
  id: string;
  company: string;
  client: string;
  description: string;
  date: string;
  contractValue: string;
  feePct: string;
  received: string;
  sourcing: Allocation[];
  selling: Allocation[];
};

const newId = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const toNumber = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

function Referrals({
  referrals,
  people,
  nameOf,
  canEdit,
}: {
  referrals: ReferralView[];
  people: PersonOpt[];
  nameOf: (id: string) => string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [form, setForm] = useState<ReferralForm | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [del, setDel] = useState<ReferralView | null>(null);

  const open = (r?: ReferralView) => {
    setError(null);
    setIsNew(!r);
    setForm(
      r
        ? {
            id: r.id,
            company: r.company,
            client: r.client,
            description: r.description,
            date: r.date,
            contractValue: r.contractValueEur ? String(r.contractValueEur) : "",
            feePct: r.feePct ? String(r.feePct) : "",
            received: r.receivedEur ? String(r.receivedEur) : "",
            sourcing: r.shares.sourcing ?? [],
            selling: r.shares.selling ?? [],
          }
        : { id: newId(), company: "", client: "", description: "", date: "", contractValue: "", feePct: "", received: "", sourcing: [], selling: [] },
    );
  };

  const fee = form ? (toNumber(form.contractValue) * toNumber(form.feePct)) / 100 : 0;
  const preview = form ? computeReferral(fee, { sourcing: form.sourcing, selling: form.selling }) : null;

  async function post(body: unknown) {
    const res = await fetch("/api/admin/retribution", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Save failed.");
  }

  async function save() {
    if (!form) return;
    setError(null);
    if (!form.company.trim()) return setError("The company is required.");
    const bad = allocationError(form.sourcing) ?? allocationError(form.selling);
    if (bad) return setError(bad);
    setSaving(true);
    try {
      const clean = (a: Allocation[]) => a.filter((x) => x.memberId && x.pct > 0);
      await post({
        action: "referral",
        id: form.id,
        company: form.company,
        client: form.client,
        description: form.description,
        date: form.date,
        contractValueEur: toNumber(form.contractValue),
        feePct: toNumber(form.feePct),
        receivedEur: toNumber(form.received),
        shares: { sourcing: clean(form.sourcing), selling: clean(form.selling) },
      });
      setForm(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!del) return;
    setSaving(true);
    try {
      await post({ action: "referral-delete", id: del.id });
      setDel(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed.");
    } finally {
      setSaving(false);
    }
  }

  const who = (r: ReferralView, key: ReferralShareKey) => {
    const a = r.shares[key] ?? [];
    return a.length ? a.map((x) => `${nameOf(x.memberId)}${a.length > 1 ? ` ${Math.round(x.pct)}%` : ""}`).join(", ") : "Not assigned";
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          A company pays HTP42 a referral fee when we help sell its services or products. The fee is split{" "}
          {REFERRAL_SPLIT.sourcing}% sourcing &amp; framing, {REFERRAL_SPLIT.htp42}% HTP42, {REFERRAL_SPLIT.selling}% selling &amp; door opening.
        </p>
        {canEdit ? <Button tone="primary" size="sm" onClick={() => open()}>+ New referral</Button> : null}
      </div>

      {referrals.length === 0 ? (
        <div className={`${frame} py-12 text-center text-sm text-slate-500`}>No referral agreements yet.</div>
      ) : (
        <DataTable minWidth={760}>
          <thead>
            <tr>
              <Th>Company</Th>
              <Th className="hidden md:table-cell">Client</Th>
              <Th align="right" className="hidden lg:table-cell">Contract value</Th>
              <Th align="right">Referral fee</Th>
              <Th align="right" className="hidden sm:table-cell">Received</Th>
              <Th className="hidden xl:table-cell">Sourcing &amp; framing</Th>
              <Th className="hidden xl:table-cell">Selling &amp; door opening</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {referrals.map((r) => (
              <Tr key={r.id}>
                <Td className="w-full max-w-0">
                  <span className="block truncate font-medium text-slate-900">{r.company}</span>
                  <span className="block truncate text-[11px] text-slate-500">{[r.date, r.description].filter(Boolean).join(" · ") || "—"}</span>
                </Td>
                <Td className="hidden md:table-cell"><span className="block max-w-[10rem] truncate">{r.client || "—"}</span></Td>
                <Td align="right" className="hidden whitespace-nowrap tabular-nums lg:table-cell">{eur(r.contractValueEur)}</Td>
                <Td align="right" className="whitespace-nowrap tabular-nums">
                  {eur(r.feeEur)} <span className="text-[11px] text-slate-400">{r.feePct}%</span>
                </Td>
                <Td align="right" className="hidden whitespace-nowrap tabular-nums text-slate-500 sm:table-cell">{eur(r.receivedEur)}</Td>
                <Td className="hidden xl:table-cell"><span className="block max-w-[11rem] truncate">{who(r, "sourcing")}</span></Td>
                <Td className="hidden xl:table-cell"><span className="block max-w-[11rem] truncate">{who(r, "selling")}</span></Td>
                <Td align="right" className="whitespace-nowrap">
                  {canEdit ? (
                    <>
                      <button onClick={() => open(r)} className="text-xs font-medium text-slate-600 hover:text-brand-700">Edit</button>
                      <button onClick={() => setDel(r)} className="ml-3 text-xs text-slate-400 hover:text-rose-600">Delete</button>
                    </>
                  ) : null}
                </Td>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      )}

      <Modal
        open={!!form}
        onClose={() => (saving ? undefined : setForm(null))}
        title={isNew ? "New referral" : "Edit referral"}
        size="lg"
        busy={saving}
        footer={
          <>
            <Button tone="secondary" size="sm" onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
            <Button tone="primary" size="sm" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
          </>
        }
      >
        {form ? (
          <>
            {error ? <div className="mb-3 rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-200">{error}</div> : null}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Company (referral agreement)" value={form.company} onChange={(v) => setForm({ ...form, company: v })} required placeholder="e.g. Embleema" />
              <FormField label="Client sold to" value={form.client} onChange={(v) => setForm({ ...form, client: v })} />
              <FormField label="Contract value (EUR)" type="number" value={form.contractValue} onChange={(v) => setForm({ ...form, contractValue: v })} hint="What the company sold to the client." />
              <FormField label="Referral fee (% of contract value)" type="number" value={form.feePct} onChange={(v) => setForm({ ...form, feePct: v })} hint={`Fee: ${eur(fee)}`} />
              <FormField label="Fee received so far (EUR)" type="number" value={form.received} onChange={(v) => setForm({ ...form, received: v })} hint="Drives the earned amounts." />
              <FormField label="Date" type="date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} />
            </div>
            <div className="mt-3">
              <FormTextarea label="Note" value={form.description} onChange={(v) => setForm({ ...form, description: v })} rows={2} />
            </div>
            <div className="mt-4 space-y-3">
              {(["sourcing", "selling"] as ReferralShareKey[]).map((k) => (
                <div key={k} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-medium text-slate-900">
                      {REFERRAL_LABELS[k]}
                      <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{REFERRAL_SPLIT[k]}%</span>
                    </span>
                    <span className="text-sm font-semibold tabular-nums">{eur((fee * REFERRAL_SPLIT[k]) / 100)}</span>
                  </div>
                  <p className="mb-2 mt-0.5 text-[11px] text-slate-500">{REFERRAL_HELP[k]}</p>
                  <AllocationEditor value={form[k]} people={people} amount={(fee * REFERRAL_SPLIT[k]) / 100} onChange={(next) => setForm({ ...form, [k]: next })} />
                </div>
              ))}
              <div className="flex items-baseline justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <span className="text-slate-600">HTP42 · {REFERRAL_SPLIT.htp42}% (signatory: contracts, invoices and collects the fee)</span>
                <span className="font-semibold tabular-nums text-slate-900">{eur(preview?.htp42 ?? 0)}</span>
              </div>
            </div>
          </>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!del}
        title="Delete this referral?"
        message={`Remove the referral with ${del?.company ?? "this company"}? This can't be undone.`}
        confirmLabel="Delete"
        confirmTone="danger"
        busy={saving}
        onCancel={() => setDel(null)}
        onConfirm={remove}
      />
    </>
  );
}
