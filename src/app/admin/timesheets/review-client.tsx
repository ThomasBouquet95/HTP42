"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminTimesheetRecord } from "@/lib/airtable";
import { Badge } from "@/components/badge";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/form-controls";
import { ConfirmDialog } from "@/components/modal";
import { SearchInput } from "@/components/search-input";
import { SegmentedTabs } from "@/components/filters";
import { formatWeekRange } from "@/lib/dates";
import { assessTimesheetHours, timesheetCommentRequired } from "@/lib/timesheet-review-rules";
import { dayIsos } from "./timesheets-export";
import { SowChip, type SowInfo } from "./timesheets-breakdown";

const DAY_KEYS = ["monday", "tuesday", "wednesday", "thursday", "friday"] as const;

type Group = {
  memberId: string;
  memberName: string;
  memberCode: string;
  underReview: AdminTimesheetRecord[];
  approved: AdminTimesheetRecord[];
  rejected: AdminTimesheetRecord[];
};

function fmtDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function initials(name: string): string {
  const parts = (name || "").trim().split(/[\s@.]+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
}

// One colour per reviewer category so approvals read at a glance:
// admin (dark), internal team member (brand), external client (emerald).
const REVIEWER_CATEGORY: Record<
  ReviewerInfo["category"],
  { label: string; ring: string; bg: string; text: string; chip: string }
> = {
  admin: { label: "Admin", ring: "ring-slate-800", bg: "bg-slate-800", text: "text-white", chip: "bg-slate-100 text-slate-600" },
  member: { label: "Team", ring: "ring-brand-500", bg: "bg-brand-600", text: "text-white", chip: "bg-brand-50 text-brand-700" },
  external: { label: "Client", ring: "ring-emerald-500", bg: "bg-emerald-600", text: "text-white", chip: "bg-emerald-50 text-emerald-700" },
  system: { label: "Auto", ring: "ring-slate-300", bg: "bg-slate-200", text: "text-slate-600", chip: "bg-slate-100 text-slate-500" },
};

// Who approved/rejected: a photo (or initials) bubble ringed + chipped by
// category, the reviewer's name, and the decision date.
function ReviewerLine({
  status,
  at,
  info,
}: {
  status: string;
  at: string | null;
  info: ReviewerInfo | null;
}) {
  const verb = status === "Approved" ? "Approved" : status === "Rejected" ? "Rejected" : status;
  if (!info) {
    return (
      <div className="text-[11px] text-slate-500">
        {verb}
        {at ? ` · ${fmtDate(at)}` : ""}
      </div>
    );
  }
  const meta = REVIEWER_CATEGORY[info.category];
  return (
    <div className="flex items-center gap-2">
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold ring-2 ${meta.ring} ${
          info.photoUrl ? "" : `${meta.bg} ${meta.text}`
        }`}
      >
        {info.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={info.photoUrl} alt="" className="h-full w-full object-cover demo-blur" />
        ) : (
          initials(info.name)
        )}
      </span>
      <div className="min-w-0 text-[11px] text-slate-500">
        <span>{verb} by </span>
        <span className="font-medium text-slate-800">{info.name}</span>
        <span
          className={`ml-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${meta.chip}`}
        >
          {meta.label}
        </span>
        {at ? <span className="text-slate-400"> · {fmtDate(at)}</span> : null}
      </div>
    </div>
  );
}

// Admin timesheet review, master-detail like Payment Review: a left rail of
// members (with a "to review" badge), and per-member Under review / Approved /
// Rejected sections. Approve/Reject (and override) happen here, not in Overview.
export type ReviewerMember = {
  fullName: string;
  email: string;
  personalEmail: string;
  photoUrl: string | null;
};

type ReviewerInfo = {
  name: string;
  category: "admin" | "member" | "external" | "system";
  photoUrl: string | null;
};

export function TimesheetReviewClient({
  timesheets,
  sowByStaffing,
  scopeProjects,
  members,
  onEdit,
}: {
  timesheets: AdminTimesheetRecord[];
  sowByStaffing?: Record<string, SowInfo>;
  // When set, this reviewer (a Project Manager) only sees these projects.
  // Rendered as a banner so the limited scope is explicit, not implied.
  scopeProjects?: string[] | null;
  // Member directory to resolve WHO reviewed (name/email → photo + category).
  members?: ReviewerMember[];
  onEdit?: (t: AdminTimesheetRecord) => void;
}) {
  const router = useRouter();

  // name/email (lowercased) → { photo, htp42 }. Lets a decided row show the
  // reviewer's photo + a colour by category.
  const reviewerIndex = useMemo(() => {
    const byKey = new Map<string, { photoUrl: string | null; htp42: boolean }>();
    for (const m of members ?? []) {
      const htp42 = [m.email, m.personalEmail].some((e) =>
        (e || "").trim().toLowerCase().endsWith("@htp42.com"),
      );
      const entry = { photoUrl: m.photoUrl, htp42 };
      for (const k of [m.fullName, m.email, m.personalEmail]) {
        const key = (k || "").trim().toLowerCase();
        if (key) byKey.set(key, entry);
      }
    }
    return byKey;
  }, [members]);

  const resolveReviewer = useCallback(
    (reviewedBy: string, method: string): ReviewerInfo | null => {
      const name = (reviewedBy || "").trim();
      if (!name) return null;
      if (/^system/i.test(name)) return { name: "Auto-approved", category: "system", photoUrl: null };
      const match = reviewerIndex.get(name.toLowerCase());
      // Admin-panel reviews → "admin"; client reviews split into internal
      // members (HTP42 email on file) vs external client reviewers.
      const category: ReviewerInfo["category"] =
        method === "Admin" ? "admin" : match?.htp42 ? "member" : "external";
      return { name, category, photoUrl: match?.photoUrl ?? null };
    },
    [reviewerIndex],
  );
  const [rows, setRows] = useState(timesheets);
  useEffect(() => setRows(timesheets), [timesheets]);

  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>();
    for (const t of rows) {
      if (t.status !== "Submitted" && t.status !== "Approved" && t.status !== "Rejected") continue;
      const key = t.memberRecordId || t.memberCode || "—";
      const g =
        map.get(key) ??
        {
          memberId: key,
          memberName: t.memberName || t.memberCode,
          memberCode: t.memberCode,
          underReview: [],
          approved: [],
          rejected: [],
        };
      if (t.status === "Submitted") g.underReview.push(t);
      else if (t.status === "Approved") g.approved.push(t);
      else g.rejected.push(t);
      map.set(key, g);
    }
    const sortWeek = (a: AdminTimesheetRecord, b: AdminTimesheetRecord) =>
      (b.startDate ?? "").localeCompare(a.startDate ?? "");
    const list = [...map.values()];
    for (const g of list) {
      g.underReview.sort(sortWeek);
      g.approved.sort(sortWeek);
      g.rejected.sort(sortWeek);
    }
    // Members with pending reviews first, then most-recently-active.
    return list.sort(
      (a, b) => b.underReview.length - a.underReview.length || a.memberName.localeCompare(b.memberName),
    );
  }, [rows]);

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(groups[0]?.memberId ?? null);
  // Under-review work splits by who reviews it (from the staffing): Admin vs
  // Client. Approved / Rejected are shared regardless of method.
  const [statusTab, setStatusTab] = useState<
    "reviewAdmin" | "reviewClient" | "approved" | "rejected"
  >("reviewAdmin");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  // An admin deciding a client-reviewed timesheet overrides the client, so we
  // confirm first (any Approve/Reject on a Client-method timesheet).
  const [overwriteConfirm, setOverwriteConfirm] = useState<
    { id: string; action: "approve" | "reject"; comment: string; confidence?: string } | null
  >(null);
  const [toast, setToast] = useState<{ kind: "ok" | "error"; msg: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // One-time cutover helper: legacy timesheets still marked "Invoiced" from
  // before the approval workflow. Offer a one-click reset to Under review.
  const invoicedCount = useMemo(
    () => timesheets.filter((t) => t.status === "Invoiced").length,
    [timesheets],
  );
  const [migrating, setMigrating] = useState(false);
  async function resetLegacyInvoiced() {
    if (
      !window.confirm(
        `Reset ${invoicedCount} timesheet(s) still marked "Invoiced" back to Under review? Do this once, at cutover. It does not affect Paid weeks.`,
      )
    )
      return;
    setMigrating(true);
    try {
      const res = await fetch("/api/admin/timesheets/migrate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: "RESET-INVOICED-TO-UNDER-REVIEW" }),
      });
      const d = (await res.json().catch(() => ({}))) as { updated?: number; error?: string };
      if (!res.ok) throw new Error(d.error ?? "Reset failed.");
      setToast({ kind: "ok", msg: `Reset ${d.updated ?? 0} timesheet(s) to Under review` });
      router.refresh();
    } catch (e) {
      setToast({ kind: "error", msg: e instanceof Error ? e.message : "Reset failed." });
    } finally {
      setMigrating(false);
    }
  }
  const legacyBanner =
    invoicedCount > 0 ? (
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
        <span>
          <strong>{invoicedCount}</strong> timesheet{invoicedCount === 1 ? "" : "s"} still marked
          &ldquo;Invoiced&rdquo; from before the approval workflow.
        </span>
        <button
          type="button"
          onClick={resetLegacyInvoiced}
          disabled={migrating}
          className="ml-auto rounded-md bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
        >
          {migrating ? "Resetting…" : "Reset to Under review"}
        </button>
      </div>
    ) : null;

  // "Paid" is a payment status, not a timesheet one. Offer a one-click reset of
  // any timesheets stuck at Paid back to Approved.
  const paidCount = useMemo(
    () => timesheets.filter((t) => t.status === "Paid").length,
    [timesheets],
  );
  async function resetPaid() {
    if (
      !window.confirm(
        `Reset ${paidCount} timesheet(s) marked "Paid" back to Approved? Paid is a payment status, not a timesheet one.`,
      )
    )
      return;
    setMigrating(true);
    try {
      const res = await fetch("/api/admin/timesheets/migrate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: "RESET-PAID-TO-APPROVED" }),
      });
      const d = (await res.json().catch(() => ({}))) as { updated?: number; error?: string };
      if (!res.ok) throw new Error(d.error ?? "Reset failed.");
      setToast({ kind: "ok", msg: `Reset ${d.updated ?? 0} timesheet(s) to Approved` });
      router.refresh();
    } catch (e) {
      setToast({ kind: "error", msg: e instanceof Error ? e.message : "Reset failed." });
    } finally {
      setMigrating(false);
    }
  }
  const paidBanner =
    paidCount > 0 ? (
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
        <span>
          <strong>{paidCount}</strong> timesheet{paidCount === 1 ? "" : "s"} marked
          &ldquo;Paid&rdquo;. A timesheet stops at Approved (paid is tracked on the payment).
        </span>
        <button
          type="button"
          onClick={resetPaid}
          disabled={migrating}
          className="ml-auto rounded-md bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
        >
          {migrating ? "Resetting…" : "Reset to Approved"}
        </button>
      </div>
    ) : null;

  // Scope banner: spell out that this reviewer only sees the projects they
  // manage, and name them. Shown for Project Managers (scopeProjects set).
  const scopeBanner =
    scopeProjects && scopeProjects.length > 0 ? (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-brand-200 bg-brand-50 px-4 py-2.5 text-xs text-brand-800">
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="currentColor" aria-hidden>
          <path d="M8 1a4 4 0 0 0-4 4v2H3.5A1.5 1.5 0 0 0 2 8.5v5A1.5 1.5 0 0 0 3.5 15h9a1.5 1.5 0 0 0 1.5-1.5v-5A1.5 1.5 0 0 0 12.5 7H12V5a4 4 0 0 0-4-4Zm2.5 6h-5V5a2.5 2.5 0 0 1 5 0v2Z" />
        </svg>
        <span>
          You review timesheets only for the {scopeProjects.length} project
          {scopeProjects.length === 1 ? "" : "s"} you manage:
        </span>
        <span className="font-semibold demo-blur">{scopeProjects.join(", ")}</span>
      </div>
    ) : null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) => g.memberName.toLowerCase().includes(q) || g.memberCode.toLowerCase().includes(q),
    );
  }, [groups, search]);

  // Keep a valid selection as the list changes.
  useEffect(() => {
    if (groups.length === 0) setSelectedId(null);
    else if (!groups.some((g) => g.memberId === selectedId)) setSelectedId(groups[0].memberId);
  }, [groups, selectedId]);

  const selected = useMemo(
    () => groups.find((g) => g.memberId === selectedId) ?? null,
    [groups, selectedId],
  );

  // Hours actually logged per staffing (across the whole logged lifecycle, not
  // just the review states) so a heading can show used-vs-agreed for the admin.
  const usedByStaffing = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of rows) {
      if (!["Submitted", "Approved", "Invoiced", "Paid"].includes(t.status)) continue;
      if (!t.staffingCode) continue;
      m.set(t.staffingCode, (m.get(t.staffingCode) ?? 0) + t.totalHours);
    }
    return m;
  }, [rows]);

  // Hours already ACCEPTED per staffing (Approved / Invoiced / Paid, excluding
  // weeks still under review), so approving a new week can be assessed against
  // the staffing's agreed hours.
  const approvedByStaffing = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of rows) {
      if (!["Approved", "Invoiced", "Paid"].includes(t.status)) continue;
      if (!t.staffingCode) continue;
      m.set(t.staffingCode, (m.get(t.staffingCode) ?? 0) + t.totalHours);
    }
    return m;
  }, [rows]);

  // Projects the selected member has timesheets on (via their staffings), with
  // the count still under review — the actionable ones lead the selector.
  const memberProjects = useMemo(() => {
    if (!selected) return [] as { code: string; name: string; pending: number }[];
    const m = new Map<string, { code: string; name: string; pending: number }>();
    const ensure = (t: AdminTimesheetRecord) => {
      const code = t.projectCode || "—";
      const e = m.get(code) ?? { code, name: t.projectName || t.projectCode || "—", pending: 0 };
      m.set(code, e);
      return e;
    };
    for (const t of selected.underReview) ensure(t).pending += 1;
    for (const t of selected.approved) ensure(t);
    for (const t of selected.rejected) ensure(t);
    return [...m.values()].sort(
      (a, b) => b.pending - a.pending || a.name.localeCompare(b.name),
    );
  }, [selected]);
  const [projectFilter, setProjectFilter] = useState<string>("all");
  useEffect(() => setProjectFilter("all"), [selectedId]);
  const byProject = (list: AdminTimesheetRecord[]) =>
    projectFilter === "all" ? list : list.filter((t) => (t.projectCode || "—") === projectFilter);
  const staffingCodeForProject = (code: string) =>
    [...(selected?.underReview ?? []), ...(selected?.approved ?? []), ...(selected?.rejected ?? [])].find(
      (t) => (t.projectCode || "—") === code,
    )?.staffingCode ?? "";

  // The under-review queue splits by the staffing's review method: Client
  // (reviewMethod set to "Client" at submit, awaiting the client's email
  // decision) vs Admin (everything else, which the admin reviews here).
  const underReviewClient = (selected?.underReview ?? []).filter((t) => t.reviewMethod === "Client");
  const underReviewAdmin = (selected?.underReview ?? []).filter((t) => t.reviewMethod !== "Client");

  async function decide(id: string, action: "approve" | "reject", comment: string, confidence?: string) {
    const previous = rows.find((r) => r.id === id)?.status;
    if (!previous) return;
    const next = action === "approve" ? "Approved" : "Rejected";
    setSavingId(id);
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status: next } : r)));
    try {
      const res = await fetch(`/api/admin/timesheets/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, comment: comment.trim() || undefined, confidence }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error ?? `Update failed (HTTP ${res.status})`);
      }
      setToast({ kind: "ok", msg: action === "approve" ? "Timesheet approved" : "Timesheet rejected" });
      router.refresh();
    } catch (e) {
      setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status: previous } : r)));
      setToast({ kind: "error", msg: e instanceof Error ? e.message : "Update failed" });
    } finally {
      setSavingId(null);
    }
  }

  // Resend (or first-time send) the client review request for a week that is
  // awaiting the client — e.g. submitted before client-review emailing existed.
  async function resendReview(id: string) {
    setResendingId(id);
    try {
      const res = await fetch(`/api/admin/timesheets/${encodeURIComponent(id)}/resend-review`, {
        method: "POST",
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error ?? `Send failed (HTTP ${res.status})`);
      }
      setToast({ kind: "ok", msg: "Review request sent to the client" });
      router.refresh();
    } catch (e) {
      setToast({ kind: "error", msg: e instanceof Error ? e.message : "Send failed" });
    } finally {
      setResendingId(null);
    }
  }

  // Any admin decision on a Client-reviewed timesheet overrides the client, so
  // it goes through a confirmation first; admin-reviewed ones decide directly.
  function requestDecide(id: string, action: "approve" | "reject", comment: string, confidence?: string) {
    const t = rows.find((r) => r.id === id);
    if (t && t.reviewMethod === "Client") {
      setOverwriteConfirm({ id, action, comment, confidence });
      return;
    }
    decide(id, action, comment, confidence);
  }

  if (groups.length === 0) {
    return (
      <div className="space-y-4">
        {scopeBanner}
        {legacyBanner}
        {paidBanner}
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
          <div className="text-sm font-medium text-slate-800">Nothing to review</div>
          <p className="mt-1 text-xs text-slate-500">
            {scopeProjects && scopeProjects.length > 0
              ? "Submitted timesheets on your projects appear here for approval, grouped by member."
              : "Submitted timesheets appear here for approval, grouped by member."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {scopeBanner}
      {legacyBanner}
      {paidBanner}
      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* Member list */}
      <div className="self-start overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Search members…" className="w-full" />
        </div>
        <ul className="max-h-[72vh] divide-y divide-slate-100 overflow-y-auto">
          {filtered.length === 0 ? (
            <li className="p-6 text-center text-xs text-slate-400">No members match.</li>
          ) : (
            filtered.map((g) => {
              const active = g.memberId === selectedId;
              return (
                <li key={g.memberId}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(g.memberId)}
                    aria-pressed={active}
                    className={`flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors ${
                      active ? "bg-brand-50" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-sm font-medium demo-blur ${active ? "text-brand-800" : "text-slate-900"}`}>
                        {g.memberName || g.memberCode || "—"}
                      </div>
                      {g.memberCode ? (
                        <div className="font-mono text-[11px] text-slate-400">{g.memberCode}</div>
                      ) : null}
                    </div>
                    {g.underReview.length > 0 ? (
                      <Badge tone="warning">{g.underReview.length} to review</Badge>
                    ) : null}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>

      {/* Detail */}
      {selected ? (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 demo-blur">
              {selected.memberName || selected.memberCode || "—"}
            </h2>
            {selected.memberCode ? (
              <div className="text-xs text-slate-500 demo-blur">{selected.memberCode}</div>
            ) : null}
          </div>

          <ProjectSelector
            projects={memberProjects}
            value={projectFilter}
            onChange={setProjectFilter}
            sowByStaffing={sowByStaffing}
            staffingCodeByProject={staffingCodeForProject}
          />

          <SegmentedTabs
            ariaLabel="Review status"
            value={statusTab}
            onChange={setStatusTab}
            options={[
              {
                value: "reviewAdmin",
                label: "Review · Admin",
                badge: <CountBadge n={byProject(underReviewAdmin).length} tone="warning" />,
              },
              {
                value: "reviewClient",
                label: "Review · Client",
                badge: <CountBadge n={byProject(underReviewClient).length} tone="warning" />,
              },
              {
                value: "approved",
                label: "Approved",
                badge: <CountBadge n={byProject(selected.approved).length} tone="muted" />,
              },
              {
                value: "rejected",
                label: "Rejected",
                badge: <CountBadge n={byProject(selected.rejected).length} tone="muted" />,
              },
            ]}
          />

          <ProjectGroups
            items={byProject(
              statusTab === "reviewAdmin"
                ? underReviewAdmin
                : statusTab === "reviewClient"
                  ? underReviewClient
                  : statusTab === "approved"
                    ? selected.approved
                    : selected.rejected,
            )}
            empty={
              statusTab === "reviewAdmin"
                ? "Nothing awaiting admin review for this member."
                : statusTab === "reviewClient"
                  ? "Nothing awaiting client review for this member."
                  : statusTab === "approved"
                    ? "No approved timesheets yet."
                    : "No rejected timesheets."
            }
            savingId={savingId}
            onDecide={requestDecide}
            onEdit={onEdit}
            onResend={resendReview}
            resendingId={resendingId}
            sowByStaffing={sowByStaffing}
            usedByStaffing={usedByStaffing}
            approvedByStaffing={approvedByStaffing}
            resolveReviewer={resolveReviewer}
          />
        </div>
      ) : null}

      {toast ? (
        <div
          role="status"
          className={`pointer-events-none fixed bottom-4 right-4 z-[70] rounded-lg border px-3 py-2 text-xs shadow-lg ${
            toast.kind === "error"
              ? "border-red-300 bg-red-50 text-red-800"
              : "border-emerald-300 bg-emerald-50 text-emerald-800"
          }`}
        >
          {toast.msg}
        </div>
      ) : null}
      </div>

      <ConfirmDialog
        open={!!overwriteConfirm}
        title={overwriteConfirm?.action === "reject" ? "Reject instead of the client?" : "Approve instead of the client?"}
        message={(() => {
          const t = overwriteConfirm ? rows.find((r) => r.id === overwriteConfirm.id) : null;
          const week = t ? formatWeekRange(t.startDate, t.endDate) : "this week";
          const verb = overwriteConfirm?.action === "reject" ? "Rejecting" : "Approving";
          return `The client was asked to review ${week} by email and hasn't decided yet. ${verb} it now records your decision and overrides the client's pending review. Continue?`;
        })()}
        confirmLabel={overwriteConfirm?.action === "reject" ? "Reject anyway" : "Approve anyway"}
        confirmTone={overwriteConfirm?.action === "reject" ? "danger" : "primary"}
        onCancel={() => setOverwriteConfirm(null)}
        onConfirm={() => {
          const c = overwriteConfirm;
          setOverwriteConfirm(null);
          if (c) decide(c.id, c.action, c.comment, c.confidence);
        }}
      />
    </div>
  );
}

// Small count pill for the status tabs — amber for the actionable
// "under review", muted slate otherwise. Hidden at zero.
function CountBadge({ n, tone }: { n: number; tone: "warning" | "muted" }) {
  if (n === 0) return null;
  const cls =
    tone === "warning" ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-600";
  return (
    <span className={`inline-flex items-center rounded-full px-1.5 text-[11px] font-semibold ${cls}`}>
      {n}
    </span>
  );
}

// On-top project selector for the chosen member: subtabs when there are a few
// projects, a dropdown when there are many. Shows the picked project's SOW
// link inline. Hidden when the member has a single project (nothing to pick).
function ProjectSelector({
  projects,
  value,
  onChange,
}: {
  projects: { code: string; name: string; pending: number }[];
  value: string;
  onChange: (v: string) => void;
  sowByStaffing?: Record<string, SowInfo>;
  staffingCodeByProject: (code: string) => string;
}) {
  if (projects.length <= 1) return null;

  // Projects awaiting review lead as pills; the rest (fully approved/rejected)
  // are tucked into a dropdown so a member with many projects stays scannable.
  const pending = projects.filter((p) => p.pending > 0);
  const others = projects.filter((p) => p.pending === 0);
  const otherActive = others.some((p) => p.code === value);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
        <ProjChip active={value === "all"} onClick={() => onChange("all")}>
          All
        </ProjChip>
        {pending.map((p) => (
          <ProjChip key={p.code} active={value === p.code} onClick={() => onChange(p.code)}>
            <span className="truncate">{p.code}</span>
            <span className="ml-1 inline-flex items-center rounded-full bg-amber-100 px-1 text-[11px] font-semibold text-amber-800">
              {p.pending}
            </span>
          </ProjChip>
        ))}
      </div>
      {others.length > 0 ? (
        <select
          value={otherActive ? value : ""}
          onChange={(e) => onChange(e.target.value || "all")}
          title="Other projects (fully reviewed)"
          className={`h-7 max-w-[12rem] rounded-md border px-2 text-xs focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 ${
            otherActive ? "border-brand-300 font-medium text-brand-800" : "border-slate-300 text-slate-600"
          }`}
        >
          <option value="">Reviewed… ({others.length})</option>
          {others.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </select>
      ) : null}
    </div>
  );
}

function ProjChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex max-w-[10rem] items-center rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
        active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

// The active status's timesheets, grouped by project. Each project heading
// carries its SOW link and the member's total hours on that project.
function ProjectGroups({
  items,
  empty,
  savingId,
  onDecide,
  onEdit,
  onResend,
  resendingId,
  sowByStaffing,
  usedByStaffing,
  approvedByStaffing,
  resolveReviewer,
}: {
  items: AdminTimesheetRecord[];
  empty: string;
  savingId: string | null;
  onDecide: (id: string, action: "approve" | "reject", comment: string, confidence?: string) => void;
  onEdit?: (t: AdminTimesheetRecord) => void;
  onResend?: (id: string) => void;
  resendingId?: string | null;
  sowByStaffing?: Record<string, SowInfo>;
  usedByStaffing?: Map<string, number>;
  approvedByStaffing?: Map<string, number>;
  resolveReviewer: (reviewedBy: string, method: string) => ReviewerInfo | null;
}) {
  const groups = useMemo(() => {
    const m = new Map<
      string,
      { code: string; name: string; staffingCode: string; hours: number; sheets: AdminTimesheetRecord[] }
    >();
    for (const t of items) {
      const code = t.projectCode || "—";
      const g =
        m.get(code) ??
        { code, name: t.projectName || t.projectCode || "—", staffingCode: t.staffingCode, hours: 0, sheets: [] };
      g.hours += t.totalHours;
      if (!g.staffingCode) g.staffingCode = t.staffingCode;
      g.sheets.push(t);
      m.set(code, g);
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
        {empty}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const sow = sowByStaffing?.[g.staffingCode];
        const agreed = sow?.daysAllocated != null ? sow.daysAllocated * 8 : null;
        const used = usedByStaffing?.get(g.staffingCode) ?? 0;
        const over = agreed != null && used > agreed;
        const pct = agreed && agreed > 0 ? Math.min(100, (used / agreed) * 100) : used > 0 ? 100 : 0;
        return (
          <div key={g.code}>
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-800 demo-blur">{g.name}</span>
              <span className="font-mono text-[11px] text-slate-400">{g.code}</span>
              <SowChip sow={sow} />
              {/* Hours used vs agreed — prominent meter so an admin can sanity-
                  check effort against the staffing allocation at a glance. */}
              <div
                className={`ml-auto inline-flex items-center gap-2 rounded-md border px-2 py-1 ${
                  over ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-white"
                }`}
                title="Hours logged (all statuses) vs hours agreed on the staffing"
              >
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${over ? "bg-rose-500" : "bg-emerald-500"}`}
                    style={{ width: `${Math.max(pct, used > 0 ? 4 : 0)}%` }}
                  />
                </div>
                <span className={`text-xs font-semibold tabular-nums ${over ? "text-rose-700" : "text-slate-800"}`}>
                  {used.toFixed(1)}
                  {agreed != null ? ` / ${agreed.toFixed(0)}` : ""} h
                </span>
                <span className="text-[11px] uppercase tracking-wide text-slate-400">
                  {agreed != null ? "used / agreed" : "used"}
                </span>
              </div>
            </div>
            <div className="space-y-3">
              {g.sheets.map((t) => {
                const sowT = sowByStaffing?.[t.staffingCode];
                const allocatedHours = sowT?.daysAllocated != null ? sowT.daysAllocated * 8 : null;
                const approvedHours = approvedByStaffing?.get(t.staffingCode) ?? 0;
                return (
                  <ReviewCard
                    key={t.id}
                    t={t}
                    saving={savingId === t.id}
                    onDecide={onDecide}
                    onEdit={onEdit}
                    onResend={onResend}
                    resending={resendingId === t.id}
                    resolveReviewer={resolveReviewer}
                    allocatedHours={allocatedHours}
                    approvedHours={approvedHours}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CardChevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 12 12"
      className={`h-3 w-3 shrink-0 text-slate-400 transition-transform ${open ? "rotate-90" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <path d="M4.5 3 7.5 6 4.5 9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ReviewCard({
  t,
  saving,
  onDecide,
  onEdit,
  onResend,
  resending = false,
  resolveReviewer,
  allocatedHours = null,
  approvedHours = 0,
}: {
  t: AdminTimesheetRecord;
  saving: boolean;
  onDecide: (id: string, action: "approve" | "reject", comment: string, confidence?: string) => void;
  onEdit?: (t: AdminTimesheetRecord) => void;
  onResend?: (id: string) => void;
  resending?: boolean;
  resolveReviewer: (reviewedBy: string, method: string) => ReviewerInfo | null;
  allocatedHours?: number | null;
  approvedHours?: number;
}) {
  const decided = t.status === "Approved" || t.status === "Rejected";
  // Under review AND configured for client review → the client decides by email;
  // the admin isn't the reviewer here (but can still override).
  const clientPending = t.status === "Submitted" && t.reviewMethod === "Client";
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  // A rejection must state why; flagged if Reject is clicked with no reason.
  const [reasonMissing, setReasonMissing] = useState(false);
  // Decided and client-pending cards stay clean: the admin Approve/Reject is an
  // override, revealed on demand so it isn't mistaken for the primary action.
  const [overriding, setOverriding] = useState(false);
  const dates = dayIsos(t.startDate);
  const showActions = (t.status === "Submitted" && !clientPending) || overriding;

  // Hours assessment: how approving THIS week sits against the staffing's agreed
  // hours. Amber near the cap, red over it — with a compulsory comment then.
  const assessment = assessTimesheetHours({ allocatedHours, approvedHours, thisHours: t.totalHours });
  const requireComment = assessment.confidence !== "green";
  const commentMissing = reasonMissing;

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      {/* Header: click to expand the day breakdown; edit sits alongside. */}
      <div className="flex w-full items-center gap-2 px-3 py-2 hover:bg-slate-50">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <CardChevron open={open} />
          <span className="text-[11px] font-medium text-slate-700">
            {t.startDate && t.endDate ? formatWeekRange(t.startDate, t.endDate) : "—"}
          </span>
          {clientPending ? (
            <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
              Awaiting client
            </span>
          ) : t.reviewMethod === "Client" ? (
            <span className="text-[11px] text-slate-400">client</span>
          ) : null}
          <StatusBadge
            status={t.status}
            review={{
              reviewMethod: t.reviewMethod || undefined,
              reviewedBy: t.reviewedBy || undefined,
              reviewedAt: t.reviewedAt,
              reviewComment: t.reviewComment || undefined,
            }}
          />
        </button>
        <span className="text-sm font-semibold tabular-nums text-slate-900">
          {t.totalHours.toFixed(1)} h
        </span>
        {clientPending && onResend ? (
          <button
            type="button"
            onClick={() => onResend(t.id)}
            disabled={resending}
            title="Send the Approve / Reject email to the client reviewer again"
            className="inline-flex shrink-0 items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
          >
            {resending ? "Sending…" : "Resend request"}
          </button>
        ) : null}
        {onEdit ? (
          <button
            type="button"
            onClick={() => onEdit(t)}
            title="Edit this week's hours and tasks"
            aria-label="Edit timesheet"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-brand-50 hover:text-brand-700"
          >
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              <path d="M11 2.5l2.5 2.5L6 12.5 3 13l.5-3L11 2.5z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : null}
      </div>

      {open ? (
        <dl className="border-t border-slate-100 px-3 py-1.5 text-[11px]">
          {DAY_KEYS.map((k) => (
            <div key={k} className="flex gap-3 py-0.5">
              <dt className="w-24 shrink-0 text-slate-500">
                {k.slice(0, 3).replace(/^./, (c) => c.toUpperCase())}
                {dates[k] ? <span className="ml-1 text-slate-400">{dates[k]}</span> : null}
              </dt>
              <dd className="w-12 shrink-0 tabular-nums text-slate-700">
                {t[k].hours ? t[k].hours.toFixed(2) : <span className="text-slate-300">—</span>}
              </dd>
              <dd className="min-w-0 flex-1 whitespace-pre-line text-slate-600 demo-blur">
                {t[k].task || <span className="text-slate-300">—</span>}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {/* Actions. Admin-review weeks show Approve/Reject directly. Client-review
          weeks wait on the client by default; the admin can opt in to decide it
          themselves ("Review it myself"), which is clearly flagged as an
          override and confirmed before it lands. */}
      <div className="border-t border-slate-100 px-3 py-2">
        {showActions ? (
          <div className="flex flex-col gap-2">
            {overriding ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1">
                <span className="text-[11px] font-medium text-amber-800">
                  Deciding this yourself will override the client&apos;s pending review.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOverriding(false);
                    setComment("");
                  }}
                  className="shrink-0 text-[11px] font-medium text-amber-800 hover:underline"
                >
                  Cancel
                </button>
              </div>
            ) : null}
            {assessment.confidence !== "green" ? (
              <div
                className={`flex items-start gap-1.5 rounded-md border px-2 py-1 text-[11px] ${
                  assessment.confidence === "red"
                    ? "border-rose-300 bg-rose-50 text-rose-800"
                    : "border-amber-300 bg-amber-50 text-amber-900"
                }`}
              >
                <span
                  className={`mt-px inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                    assessment.confidence === "red" ? "bg-rose-500" : "bg-amber-500"
                  }`}
                  aria-hidden
                >
                  !
                </span>
                <span>
                  <span className="font-semibold">
                    {assessment.confidence === "red" ? "Over agreed hours." : "Near agreed hours."}
                  </span>{" "}
                  {assessment.reason} A comment is required.
                </span>
              </div>
            ) : null}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  if (reasonMissing) setReasonMissing(false);
                }}
                placeholder={requireComment ? "Comment required (hours near/over agreed)" : "Comment (required to reject)"}
                aria-invalid={commentMissing}
                className={`h-8 min-w-0 flex-1 rounded-md border px-2.5 text-xs focus:outline-none focus:ring-1 ${
                  commentMissing
                    ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500"
                    : "border-slate-300 focus:border-brand-600 focus:ring-brand-600"
                }`}
              />
              <Button
                tone="primary"
                size="sm"
                disabled={saving || t.status === "Approved"}
                onClick={() => {
                  if (timesheetCommentRequired(assessment.confidence, comment)) {
                    setReasonMissing(true);
                    return;
                  }
                  onDecide(t.id, "approve", comment, assessment.confidence);
                }}
              >
                Approve
              </Button>
              <Button
                tone="danger"
                size="sm"
                disabled={saving || t.status === "Rejected"}
                onClick={() => {
                  if (!comment.trim()) {
                    setReasonMissing(true);
                    return;
                  }
                  onDecide(t.id, "reject", comment, assessment.confidence);
                }}
              >
                Reject
              </Button>
            </div>
            {commentMissing ? (
              <p className="text-[11px] font-medium text-rose-600">
                {requireComment
                  ? "A comment is required because this is near or over the agreed hours."
                  : "Please add a reason before rejecting."}
              </p>
            ) : null}
          </div>
        ) : clientPending ? (
          <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5">
            <span aria-hidden className="text-sm">✉</span>
            <span className="min-w-0 flex-1 text-[11px] text-amber-800">
              Sent to the client to review by email, waiting for their decision. No action needed.
            </span>
            <button
              type="button"
              onClick={() => setOverriding(true)}
              className="shrink-0 rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
            >
              Review it myself
            </button>
          </div>
        ) : (
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <ReviewerLine
                status={t.status}
                at={t.reviewedAt}
                info={resolveReviewer(t.reviewedBy, t.reviewMethod || "")}
              />
              {t.reviewComment ? (
                <div className="mt-1 rounded-md bg-slate-50 px-2 py-1 text-[11px] text-slate-700 whitespace-pre-line">
                  <span className="font-medium text-slate-500">Comment:</span> {t.reviewComment}
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setOverriding(true)}
              className="shrink-0 self-start text-[11px] font-medium text-slate-500 hover:text-slate-800"
            >
              Change decision
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
