"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/form-controls";
import { Modal } from "@/components/modal";
import type { PersonOpt } from "@/components/retribution/allocation-editor";
import type { ClientStructure, Department } from "@/lib/retribution-store";

export type ClientProject = { id: string; code: string; name: string; status: string; departmentId: string };

const input =
  "h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900 hover:border-slate-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";
const label = "text-[11px] font-medium uppercase tracking-wide text-slate-500";
const newId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// Who owns the relationship with a client. A client can be divided into
// departments, each with its own owner; projects are assigned to a department.
// The owner is the default "Relationship owner" in a project's retribution.
export function AccountStructureModal({
  client,
  structure,
  projects,
  people,
  canEdit,
  onClose,
}: {
  client: { id: string; code: string; name: string };
  structure: ClientStructure;
  projects: ClientProject[];
  people: PersonOpt[];
  canEdit: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [ownerId, setOwnerId] = useState(structure.ownerId);
  const [departments, setDepartments] = useState<Department[]>(structure.departments);
  const [assign, setAssign] = useState<Record<string, string>>(
    Object.fromEntries(projects.map((p) => [p.id, p.departmentId])),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setDep = (id: string, patch: Partial<Department>) =>
    setDepartments((list) => list.map((d) => (d.id === id ? { ...d, ...patch } : d)));

  function removeDep(id: string) {
    setDepartments((list) => list.filter((d) => d.id !== id));
    // Projects of a removed department fall back to the client level.
    setAssign((a) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v === id ? "" : v])));
  }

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
    const named = departments.map((d) => ({ ...d, name: d.name.trim() }));
    if (named.some((d) => !d.name)) return setError("Give every department a name, or remove it.");
    if (new Set(named.map((d) => d.name.toLowerCase())).size !== named.length) return setError("Two departments have the same name.");
    setSaving(true);
    try {
      await post({ action: "client", clientId: client.id, ownerId, departments: named });
      // Only the projects whose department changed.
      for (const p of projects) {
        const next = assign[p.id] ?? "";
        if (next !== p.departmentId) await post({ action: "project-department", projectId: p.id, departmentId: next });
      }
      router.refresh();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  const PersonSelect = ({ value, onChange, empty }: { value: string; onChange: (v: string) => void; empty: string }) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} disabled={!canEdit} className={`${input} w-full min-w-0`}>
      <option value="">{empty}</option>
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
          {p.role !== "Member" ? ` · ${p.role}` : ""}
        </option>
      ))}
    </select>
  );

  return (
    <Modal
      open
      onClose={() => (saving ? undefined : onClose())}
      title={`${client.name || client.code} · ownership`}
      size="xl"
      busy={saving}
      footer={
        <>
          <Button tone="secondary" size="sm" onClick={onClose} disabled={saving}>
            {canEdit ? "Cancel" : "Close"}
          </Button>
          {canEdit ? (
            <Button tone="primary" size="sm" onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          ) : null}
        </>
      }
    >
      {error ? <div className="mb-3 rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-200">{error}</div> : null}

      <div>
        <div className={label}>Account owner</div>
        <p className="mb-1.5 mt-0.5 text-[11px] text-slate-500">
          The partner who manages and grows this client. Used as relationship owner for projects that are not in a department.
        </p>
        <div className="max-w-sm">
          <PersonSelect value={ownerId} onChange={setOwnerId} empty="No owner yet" />
        </div>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between">
          <div className={label}>Departments{departments.length ? ` · ${departments.length}` : ""}</div>
          {canEdit ? (
            <button
              type="button"
              onClick={() => setDepartments((list) => [...list, { id: newId(), name: "", ownerId: "" }])}
              className="text-xs font-medium text-brand-700 hover:underline"
            >
              + Add department
            </button>
          ) : null}
        </div>
        <p className="mb-2 mt-0.5 text-[11px] text-slate-500">
          Split the client when different partners own different parts of it (for example Clinical Operations and Regulatory Affairs).
        </p>
        {departments.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-200 px-3 py-3 text-xs text-slate-400">
            No departments. The whole client is owned by the account owner.
          </p>
        ) : (
          <div className="space-y-1.5">
            {departments.map((d) => (
              <div key={d.id} className="flex items-center gap-1.5">
                <input
                  value={d.name}
                  onChange={(e) => setDep(d.id, { name: e.target.value })}
                  disabled={!canEdit}
                  maxLength={80}
                  placeholder="Department name"
                  aria-label="Department name"
                  className={`${input} min-w-0 flex-1`}
                />
                <div className="w-[44%] min-w-0">
                  <PersonSelect value={d.ownerId} onChange={(v) => setDep(d.id, { ownerId: v })} empty="Owner: account owner" />
                </div>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => removeDep(d.id)}
                    aria-label={`Remove ${d.name || "department"}`}
                    title="Remove"
                    className="flex h-8 w-7 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                  >
                    <svg width="11" height="11" viewBox="0 0 20 20" fill="none" aria-hidden>
                      <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5">
        <div className={label}>Projects{projects.length ? ` · ${projects.length}` : ""}</div>
        {projects.length === 0 ? (
          <p className="mt-1 text-xs text-slate-400">No projects for this client yet.</p>
        ) : (
          <ul className="mt-1.5 divide-y divide-slate-100 rounded-md border border-slate-200">
            {projects.map((p) => (
              <li key={p.id} className="flex items-center gap-2 px-2.5 py-1.5">
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/retribution/${p.id}`} className="block truncate text-xs font-medium text-slate-900 hover:text-brand-700">
                    {p.name || p.code}
                  </Link>
                  <span className="block truncate font-mono text-[11px] text-slate-500">
                    {p.code}
                    {p.status ? ` · ${p.status}` : ""}
                  </span>
                </div>
                <select
                  value={assign[p.id] ?? ""}
                  onChange={(e) => setAssign((a) => ({ ...a, [p.id]: e.target.value }))}
                  disabled={!canEdit || departments.length === 0}
                  aria-label={`Department for ${p.code}`}
                  className={`${input} w-[44%] min-w-0 disabled:bg-slate-50 disabled:text-slate-400`}
                >
                  <option value="">Client level</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name || "Unnamed department"}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
