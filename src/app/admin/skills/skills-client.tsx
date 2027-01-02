"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/badge";
import { Button, FormField, FormSelect, FormTextarea } from "@/components/form-controls";
import { Modal } from "@/components/modal";
import { NetworkLevelBadge } from "@/components/network-level-badge";
import { PageHeader } from "@/components/page-header";
import { SegmentedTabs } from "@/components/filters";
import { searchMember, searchTerms } from "@/lib/member-search";
import { formatHumanDate } from "@/lib/dates";
import type { NetworkLevel } from "@/lib/airtable";
import {
  MAX_SKILL_CATEGORY,
  MAX_SKILL_DESCRIPTION,
  MAX_SKILL_NAME,
  SKILL_DOMAINS,
  SKILL_TYPES,
  compareSkillIds,
  domainName,
  type CatalogSkill,
} from "@/lib/skills-framework";

export type MemberSkillsRow = {
  id: string;
  name: string;
  code: string;
  title: string;
  level: string;
  rated: number;
  strong: number;
  roles: string[];
  topDomains: string[];
  updatedOn: string;
  updatedBy: "member" | "team" | "";
};

type Draft = {
  id: string | null; // null = new skill
  domain: string;
  category: string;
  newCategory: string;
  name: string;
  type: string;
  description: string;
  status: "Active" | "Retired";
};
const NEW_CATEGORY = "__new__";
const INPUT =
  "rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20";
const TH = "border-b border-slate-200 bg-slate-50 px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-slate-500";
const TD = "border-b border-slate-100 px-3 py-2 align-top";

export function SkillsAdminClient({
  initialCatalog,
  coverage,
  members,
  canEdit,
}: {
  initialCatalog: CatalogSkill[];
  coverage: Record<string, { rated: number; strong: number }>;
  members: MemberSkillsRow[];
  canEdit: boolean;
}) {
  const [view, setView] = useState<"members" | "catalog">("members");
  const [catalog, setCatalog] = useState(initialCatalog);
  const [memberQuery, setMemberQuery] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("all");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const withRatings = members.filter((m) => m.rated > 0 || m.roles.length > 0).length;
  const activeCount = catalog.filter((s) => s.status === "Active").length;

  const shownMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    return members.filter(
      (m) =>
        (!missingOnly || (m.rated === 0 && m.roles.length === 0)) &&
        (!q || [m.name, m.code, m.title, ...m.roles, ...m.topDomains].some((v) => v.toLowerCase().includes(q))),
    );
  }, [members, memberQuery, missingOnly]);

  const shownSkills = useMemo(() => {
    const terms = searchTerms(query);
    return catalog.filter(
      (s) =>
        (domain === "all" || s.domain === domain) &&
        (terms.length === 0 ||
          !!searchMember(
            [
              { label: "", text: `${s.name} ${s.id}`, weight: 10 },
              { label: "", text: `${s.description} ${s.category} ${s.type}`, weight: 4 },
            ],
            terms,
          )),
    );
  }, [catalog, query, domain]);

  const categoriesOf = (code: string) => [...new Set(catalog.filter((s) => s.domain === code).map((s) => s.category))];

  async function send(method: "POST" | "PUT", body: unknown) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/skills-catalog", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      const skill = data.skill as CatalogSkill;
      setCatalog((prev) => [...prev.filter((s) => s.id !== skill.id), skill].sort((a, b) => compareSkillIds(a.id, b.id)));
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const draftCategory = draft ? (draft.category === NEW_CATEGORY ? draft.newCategory.trim() : draft.category) : "";
  const saveDraft = () => {
    if (!draft) return;
    const content = { category: draftCategory, name: draft.name, type: draft.type, description: draft.description };
    void (draft.id
      ? send("PUT", { id: draft.id, status: draft.status, ...content })
      : send("POST", { domain: draft.domain, ...content }));
  };
  const setStatus = (s: CatalogSkill, status: "Active" | "Retired") =>
    void send("PUT", { id: s.id, category: s.category, name: s.name, type: s.type || "Domain", description: s.description, status });

  return (
    <>
      <PageHeader
        title="Skills"
        subtitle={`· ${withRatings} of ${members.length} members have filled in roles or skills · ${activeCount} skills in the catalog`}
        actions={
          canEdit && view === "catalog" ? (
            <Button
              tone="primary"
              size="sm"
              onClick={() => {
                setError("");
                const d = domain === "all" ? SKILL_DOMAINS[0].code : domain;
                setDraft({ id: null, domain: d, category: categoriesOf(d)[0] ?? NEW_CATEGORY, newCategory: "", name: "", type: "Technical", description: "", status: "Active" });
              }}
            >
              New skill
            </Button>
          ) : null
        }
      />
      <div className="mb-4">
        <SegmentedTabs
          ariaLabel="View"
          value={view}
          onChange={setView}
          options={[
            { value: "members", label: "Members" },
            { value: "catalog", label: "Catalog" },
          ]}
        />
      </div>
      {error && !draft ? <p className="mb-3 text-xs text-rose-600">{error}</p> : null}

      {view === "members" ? (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder="Search a member or a role"
              aria-label="Search a member"
              className={`${INPUT} w-full sm:w-64`}
            />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={missingOnly}
                onChange={(e) => setMissingOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500/40"
              />
              Not rated yet only
            </label>
            <span className="ml-auto text-[11px] text-slate-500">
              To find people by skill, search on the Members page.
            </span>
          </div>
          <div className="relative overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full max-sm:min-w-[30rem] border-separate border-spacing-0 text-xs">
              <thead>
                <tr>
                  <th className={`${TH} pl-4`}>Member</th>
                  <th className={`${TH} text-right`}>Rated</th>
                  <th className={`${TH} text-right`}>At level 3+</th>
                  <th className={`${TH} hidden md:table-cell`}>Roles and main domains</th>
                  <th className={`${TH} hidden sm:table-cell`}>Last saved</th>
                  <th className={TH}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shownMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">No member matches.</td>
                  </tr>
                ) : (
                  shownMembers.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className={`${TD} pl-4`}>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-slate-900">{m.name}</span>
                          <NetworkLevelBadge level={m.level as NetworkLevel} />
                        </div>
                        <div className="text-[11px] text-slate-500">
                          <span className="font-mono">{m.code}</span>
                          {m.title ? ` · ${m.title}` : ""}
                        </div>
                      </td>
                      <td className={`${TD} text-right tabular-nums ${m.rated ? "text-slate-900" : "text-slate-400"}`}>{m.rated || "—"}</td>
                      <td className={`${TD} text-right tabular-nums ${m.strong ? "text-slate-900" : "text-slate-400"}`}>{m.strong || "—"}</td>
                      <td className={`${TD} hidden max-w-xs text-slate-600 md:table-cell`}>
                        {m.roles.length ? <div className="font-medium text-slate-800">{m.roles.join(", ")}</div> : null}
                        {m.topDomains.join(", ") || (m.roles.length ? null : <span className="text-slate-400">—</span>)}
                      </td>
                      <td className={`${TD} hidden whitespace-nowrap text-slate-600 sm:table-cell`}>
                        {m.updatedOn ? (
                          <>
                            {formatHumanDate(m.updatedOn)}
                            {m.updatedBy === "team" ? <span className="text-slate-400"> · by the team</span> : null}
                          </>
                        ) : (
                          <span className="text-amber-700">Nothing yet</span>
                        )}
                      </td>
                      <td className={`${TD} whitespace-nowrap text-right`}>
                        <Link href={`/admin/skills/${m.id}`} className="font-medium text-brand-700 hover:underline">
                          {canEdit ? (m.rated ? "Edit" : "Add") : "View"}
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <select aria-label="Domain" value={domain} onChange={(e) => setDomain(e.target.value)} className={`${INPUT} max-w-full`}>
              <option value="all">All domains</option>
              {SKILL_DOMAINS.map((d) => (
                <option key={d.code} value={d.code}>{d.name}</option>
              ))}
            </select>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a skill"
              aria-label="Find a skill"
              className={`${INPUT} min-w-0 flex-1 sm:max-w-xs`}
            />
            <span className="ml-auto text-[11px] text-slate-500">{shownSkills.length} shown</span>
          </div>
          <div className="relative overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full border-separate border-spacing-0 text-xs">
              <thead>
                <tr>
                  <th className={`${TH} pl-4`}>ID</th>
                  <th className={TH}>Skill</th>
                  <th className={`${TH} hidden lg:table-cell`}>Category</th>
                  <th className={`${TH} hidden md:table-cell`}>Type</th>
                  <th className={`${TH} whitespace-nowrap text-right`} title="Members who rated this skill, and how many of them at level 3 or above">Rated · 3+</th>
                  <th className={TH}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shownSkills.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">No skill matches.</td>
                  </tr>
                ) : (
                  shownSkills.map((s) => {
                    const c = coverage[s.id];
                    return (
                      <tr key={s.id} className={`hover:bg-slate-50 ${s.status === "Retired" ? "text-slate-400" : ""}`}>
                        <td className={`${TD} whitespace-nowrap pl-4 font-mono text-[11px] text-slate-500`}>{s.id}</td>
                        <td className={`${TD} min-w-[14rem]`}>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`font-medium ${s.status === "Retired" ? "text-slate-500 line-through" : "text-slate-900"}`}>{s.name}</span>
                            {s.status === "Retired" ? <Badge>Retired</Badge> : null}
                          </div>
                          {s.description ? <div className="text-[11px] leading-snug text-slate-500">{s.description}</div> : null}
                          <div className="text-[11px] text-slate-400 lg:hidden">{s.category}</div>
                        </td>
                        <td className={`${TD} hidden text-slate-600 lg:table-cell`}>
                          {s.category}
                          {domain === "all" ? <div className="text-[11px] text-slate-400">{domainName(s.domain)}</div> : null}
                        </td>
                        <td className={`${TD} hidden text-slate-600 md:table-cell`}>{s.type || "—"}</td>
                        <td className={`${TD} whitespace-nowrap text-right tabular-nums ${c ? "text-slate-900" : "text-slate-300"}`}>
                          {c ? `${c.rated} · ${c.strong}` : "—"}
                        </td>
                        <td className={`${TD} whitespace-nowrap text-right`}>
                          {canEdit ? (
                            <span className="inline-flex gap-3">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setError("");
                                  setDraft({ id: s.id, domain: s.domain, category: s.category, newCategory: "", name: s.name, type: s.type || "Domain", description: s.description, status: s.status });
                                }}
                                className="font-medium text-brand-700 hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setStatus(s, s.status === "Retired" ? "Active" : "Retired")}
                                className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
                              >
                                {s.status === "Retired" ? "Restore" : "Retire"}
                              </button>
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-2 max-w-3xl text-[11px] text-slate-500">
            A skill keeps its ID for good, so ratings survive a rename. A retired skill can no longer be rated; ratings
            already given stay and still count in search.
          </p>
        </>
      )}

      <Modal
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? `Edit ${draft.id}` : "New skill"}
        busy={busy}
        footer={
          <>
            <Button onClick={() => setDraft(null)} disabled={busy}>
              Cancel
            </Button>
            <Button tone="primary" onClick={saveDraft} disabled={busy || !draft?.name.trim() || !draftCategory}>
              {busy ? "Saving…" : draft?.id ? "Save" : "Add skill"}
            </Button>
          </>
        }
      >
        {draft ? (
          <div className="space-y-4">
            {draft.id ? (
              <p className="text-xs text-slate-500">
                {domainName(draft.domain)} · {draft.category}
              </p>
            ) : (
              <>
                <FormSelect
                  label="Domain"
                  required
                  value={draft.domain}
                  onChange={(v) => setDraft({ ...draft, domain: v, category: categoriesOf(v)[0] ?? NEW_CATEGORY })}
                >
                  {SKILL_DOMAINS.map((d) => (
                    <option key={d.code} value={d.code}>{d.name}</option>
                  ))}
                </FormSelect>
                <FormSelect label="Category" required value={draft.category} onChange={(v) => setDraft({ ...draft, category: v })}>
                  {categoriesOf(draft.domain).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                  <option value={NEW_CATEGORY}>New category…</option>
                </FormSelect>
                {draft.category === NEW_CATEGORY ? (
                  <FormField
                    label="New category name"
                    required
                    value={draft.newCategory}
                    maxLength={MAX_SKILL_CATEGORY}
                    onChange={(v) => setDraft({ ...draft, newCategory: v })}
                  />
                ) : null}
              </>
            )}
            <FormField
              label="Skill"
              required
              value={draft.name}
              maxLength={MAX_SKILL_NAME}
              placeholder="e.g. Define-XML authoring"
              onChange={(v) => setDraft({ ...draft, name: v })}
            />
            <FormSelect label="Type" value={draft.type} onChange={(v) => setDraft({ ...draft, type: v })}>
              {SKILL_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </FormSelect>
            <FormTextarea
              label="Description and keywords"
              rows={2}
              value={draft.description}
              placeholder="Shown under the skill and read by the search."
              hint={
                <span className={draft.description.length > MAX_SKILL_DESCRIPTION ? "text-rose-600" : "text-slate-400"}>
                  {draft.description.length} / {MAX_SKILL_DESCRIPTION}
                </span>
              }
              onChange={(v) => setDraft({ ...draft, description: v })}
            />
            {error ? <p className="text-xs text-rose-600">{error}</p> : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
