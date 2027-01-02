"use client";

import { useEffect, useMemo, useState } from "react";
import { searchMember, searchTerms } from "@/lib/member-search";
import { formatHumanDate } from "@/lib/dates";
import {
  INTEREST,
  LANGUAGE_LEVELS,
  LAST_USED,
  ROLE_PROFILES,
  roleSkillLevels,
  MAX_SKILL_EVIDENCE,
  MAX_SKILL_YEARS,
  SKILL_DOMAINS,
  SKILL_LEVELS,
  domainName,
  levelLabel,
  type CatalogSkill,
  type Interest,
  type LastUsed,
  type SkillLevel,
  type SkillRating,
  type SkillRatings,
} from "@/lib/skills-framework";

const sameRating = (a: SkillRating | undefined, b: SkillRating | undefined) =>
  !a || !b
    ? a === b
    : a.level === b.level && a.years === b.years && a.lastUsed === b.lastUsed && a.interest === b.interest && a.evidence.trim() === b.evidence.trim();

const FIELD =
  "rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20";

// Rate skills of the framework from 1 to 5. Used by a member for their own
// skills and by an admin for a member's; `saveUrl` is where the result goes.
export function SkillRatingsEditor({
  catalog,
  initial,
  initialRoles,
  initialUpdatedOn,
  saveUrl,
}: {
  catalog: CatalogSkill[];
  initial: SkillRatings;
  initialRoles: string[];
  initialUpdatedOn: string;
  saveUrl: string;
}) {
  const [ratings, setRatings] = useState<SkillRatings>(initial);
  const [saved, setSaved] = useState<SkillRatings>(initial);
  const [updatedOn, setUpdatedOn] = useState(initialUpdatedOn);
  const [roles, setRoles] = useState<string[]>(initialRoles);
  const [savedRoles, setSavedRoles] = useState<string[]>(initialRoles);
  // "all" | "roles" (core skills of the chosen roles) | "rated" | domain code
  const [view, setView] = useState<string>(initialRoles.length ? "roles" : "all");
  const expected = useMemo(() => roleSkillLevels(roles), [roles]);
  const rolesChanged = roles.length !== savedRoles.length || roles.some((r) => !savedRoles.includes(r));
  const [query, setQuery] = useState("");
  const [details, setDetails] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  // On a phone the full list is far too long to scroll: categories start
  // folded (name and count) and open on a tap. Searching or "rated only"
  // shows everything that matches.
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setPhone(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const folding = phone && view !== "rated" && view !== "roles" && !query.trim();
  const toggleRole = (name: string) => {
    setJustSaved(false);
    setError("");
    const on = !roles.includes(name);
    setRoles((prev) => (on ? ROLE_PROFILES.map((r) => r.name).filter((n) => n === name || prev.includes(n)) : prev.filter((n) => n !== name)));
    // Picking a role brings up its core skills; dropping the last one goes back.
    if (on) setView("roles");
    else if (roles.length === 1 && view === "roles") setView("all");
  };
  const roleSkillsRated = [...expected.keys()].filter((id) => ratings[id]).length;

  const ratedCount = Object.keys(ratings).length;
  const changes = useMemo(() => {
    const ids = new Set([...Object.keys(ratings), ...Object.keys(saved)]);
    return [...ids].filter((id) => !sameRating(ratings[id], saved[id])).length + (rolesChanged ? 1 : 0);
  }, [ratings, saved, rolesChanged]);

  // Leaving with unsaved ratings asks first.
  useEffect(() => {
    if (changes === 0) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes]);

  const countByDomain = useMemo(() => {
    const out = new Map<string, { total: number; rated: number }>();
    for (const s of catalog) {
      // A retired skill only counts (and shows) for someone who rated it.
      if (s.status === "Retired" && !ratings[s.id]) continue;
      const c = out.get(s.domain) ?? { total: 0, rated: 0 };
      c.total += 1;
      if (ratings[s.id]) c.rated += 1;
      out.set(s.domain, c);
    }
    return out;
  }, [catalog, ratings]);

  // Skills on screen, grouped by category in catalog order.
  const groups = useMemo(() => {
    const terms = searchTerms(query);
    const out: { key: string; domain: string; category: string; skills: CatalogSkill[] }[] = [];
    for (const s of catalog) {
      if (s.status === "Retired" && !ratings[s.id] && !saved[s.id]) continue;
      if (
        view === "rated"
          ? !ratings[s.id] && !saved[s.id]
          : view === "roles"
            ? !expected.has(s.id)
            : view !== "all" && s.domain !== view
      ) {
        continue;
      }
      if (
        terms.length &&
        !searchMember(
          [
            { label: "", text: s.name, weight: 10 },
            { label: "", text: `${s.description} ${s.category} ${domainName(s.domain)} ${s.id}`, weight: 4 },
          ],
          terms,
        )
      ) {
        continue;
      }
      const key = `${s.domain}|${s.category}`;
      let group = out[out.length - 1];
      if (!group || group.key !== key) {
        group = { key, domain: s.domain, category: s.category, skills: [] };
        out.push(group);
      }
      group.skills.push(s);
    }
    return out;
    // `saved` keeps a skill on screen after its rating is cleared, until saved.
  }, [catalog, ratings, saved, view, query, expected]);
  const shownCount = groups.reduce((n, g) => n + g.skills.length, 0);

  const touch = () => {
    setJustSaved(false);
    setError("");
  };
  const setLevel = (id: string, level: SkillLevel) => {
    touch();
    setRatings((prev) => {
      const next = { ...prev };
      // A click on the current level clears the rating.
      if (prev[id]?.level === level) delete next[id];
      else next[id] = { ...(prev[id] ?? saved[id] ?? { years: null, lastUsed: "", interest: "", evidence: "" }), level };
      return next;
    });
  };
  const patch = (id: string, change: Partial<SkillRating>) => {
    touch();
    setRatings((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], ...change } } : prev));
  };
  const toggleDetails = (id: string) =>
    setDetails((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(saveUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ratings, roles }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save the skills.");
      setRatings(data.ratings);
      setSaved(data.ratings);
      setRoles(data.roles ?? []);
      setSavedRoles(data.roles ?? []);
      setUpdatedOn(data.updatedOn);
      setJustSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the skills.");
    } finally {
      setBusy(false);
    }
  }

  const views = [
    ...(roles.length ? [{ value: "roles", label: "Skills for my roles", count: `${roleSkillsRated}/${expected.size}` }] : []),
    { value: "all", label: "All domains", count: `${ratedCount}` },
    { value: "rated", label: "Rated skills only", count: `${ratedCount}` },
    ...SKILL_DOMAINS.filter((d) => countByDomain.has(d.code)).map((d) => ({
      value: d.code as string,
      label: d.name as string,
      count: `${countByDomain.get(d.code)!.rated}/${countByDomain.get(d.code)!.total}`,
    })),
  ];

  return (
    <div>
      {/* Step 1: the roles. Step 2, below: the skills. */}
      <section className="mb-5 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">
          <StepMark n={1} /> Roles you can take
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Pick every role you could be staffed on. Each role brings up its core skills to rate first.
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Roles you can take">
          {ROLE_PROFILES.map((r) => {
            const on = roles.includes(r.name);
            return (
              <button
                key={r.name}
                type="button"
                aria-pressed={on}
                onClick={() => toggleRole(r.name)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 sm:min-h-0 ${
                  on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-brand-400 hover:text-brand-700"
                }`}
              >
                {on ? (
                  <svg viewBox="0 0 20 20" width="12" height="12" className="shrink-0" aria-hidden>
                    <path d="M5 10.5l3.2 3.2L15 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : null}
                {r.name}
              </button>
            );
          })}
        </div>
      </section>

      <h2 className="mb-1 text-sm font-semibold text-slate-900">
        <StepMark n={2} /> Your skills
      </h2>
      <p className="mb-3 text-xs text-slate-500">
        {roles.length
          ? `Start with the ${expected.size} core skills of your role${roles.length === 1 ? "" : "s"}, then add anything else you have from the other domains.`
          : "Click a number to rate a skill. Rate only what you have and leave the rest."}
      </p>

      {/* The scale, always in view on wide screens, folded away on small ones. */}
      <details className="group mb-4 rounded-lg border border-slate-200 bg-white lg:hidden">
        <summary className="cursor-pointer list-none px-4 py-2.5 text-xs font-medium text-slate-900 [&::-webkit-details-marker]:hidden">
          The 1 to 5 scale <span className="font-normal text-slate-500 group-open:hidden">· tap to read</span>
        </summary>
        <ol className="space-y-2 border-t border-slate-100 px-4 py-3">
          {SKILL_LEVELS.map((l) => (
            <li key={l.level} className="flex gap-2 text-xs">
              <LevelMark level={l.level} />
              <span className="min-w-0 text-slate-600">
                <span className="font-medium text-slate-900">{l.label}.</span> {l.definition}
              </span>
            </li>
          ))}
        </ol>
      </details>
      <ol className="mb-4 hidden grid-cols-5 divide-x divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid">
        {SKILL_LEVELS.map((l) => (
          <li key={l.level} className="px-3 py-2.5">
            <div className="flex items-center gap-1.5">
              <LevelMark level={l.level} />
              <span className="text-xs font-semibold text-slate-900">{l.label}</span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-600">{l.definition}</p>
            <p className="mt-1 text-[11px] leading-snug text-slate-400">{l.staffing}</p>
          </li>
        ))}
      </ol>

      <div className="gap-5 lg:flex lg:items-start">
        {/* Domains: a list on wide screens, a menu on small ones. */}
        <nav aria-label="Domains" className="hidden w-60 shrink-0 lg:sticky lg:top-4 lg:block">
          <ul className="space-y-0.5">
            {views.map((v, i) => (
              <li key={v.value} className={i === (roles.length ? 3 : 2) ? "mt-2 border-t border-slate-200 pt-2" : ""}>
                <button
                  type="button"
                  aria-current={view === v.value}
                  onClick={() => setView(v.value)}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                    view === v.value ? "bg-brand-50 font-medium text-brand-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <span className="min-w-0 leading-snug">{v.label}</span>
                  {v.value === "all" ? null : (
                    <span className={`shrink-0 tabular-nums text-[11px] ${view === v.value ? "text-brand-700" : "text-slate-400"}`}>{v.count}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 flex-1">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <select
              aria-label="Domain"
              value={view}
              onChange={(e) => setView(e.target.value)}
              className={`${FIELD} py-1.5 lg:hidden`}
            >
              {views.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                  {v.value === "all" ? "" : ` (${v.count})`}
                </option>
              ))}
            </select>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a skill, e.g. SDTM, Python, pharmacokinetics"
              aria-label="Find a skill"
              className={`${FIELD} min-w-0 flex-1 py-1.5`}
            />
            <span className="shrink-0 text-[11px] text-slate-500">
              {shownCount} shown · {ratedCount} rated
            </span>
          </div>

          {groups.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-xs text-slate-500">
              {view === "rated" && !query ? "No skill rated yet. Pick a role or a domain and rate the skills you have." : "No skill matches."}
            </div>
          ) : (
            <div className="space-y-3">
              {groups.map((g) => {
                const folded = folding && !openGroups.has(g.key);
                const ratedHere = g.skills.filter((s) => ratings[s.id]).length;
                const heading = (
                  <>
                    <h2 className="text-xs font-semibold text-slate-900">{g.category}</h2>
                    <span className="text-[11px] text-slate-500">{domainName(g.domain)}</span>
                    {g.domain === "LNG" && !folded ? (
                      <span className="text-[11px] text-slate-500">· 1 = A2, 2 = B1, 3 = B2, 4 = C1, 5 = C2 or native</span>
                    ) : null}
                  </>
                );
                return (
                <section key={g.key} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {folding ? (
                    <button
                      type="button"
                      aria-expanded={!folded}
                      onClick={() =>
                        setOpenGroups((prev) => {
                          const next = new Set(prev);
                          if (next.has(g.key)) next.delete(g.key);
                          else next.add(g.key);
                          return next;
                        })
                      }
                      className={`flex w-full items-center gap-3 bg-slate-50 px-4 py-3 text-left ${folded ? "" : "border-b border-slate-200"}`}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">{heading}</span>
                      <span className={`shrink-0 text-[11px] tabular-nums ${ratedHere ? "font-semibold text-brand-700" : "text-slate-400"}`}>
                        {ratedHere}/{g.skills.length}
                      </span>
                      <svg viewBox="0 0 20 20" width="14" height="14" className={`shrink-0 text-slate-400 transition-transform ${folded ? "" : "rotate-90"}`} aria-hidden>
                        <path d="M8 6l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  ) : (
                    <header className="flex flex-wrap items-baseline gap-x-2 border-b border-slate-200 bg-slate-50 px-4 py-2">{heading}</header>
                  )}
                  {folded ? null : (
                  <ul>
                    {g.skills.map((s) => {
                      const r = ratings[s.id];
                      const hasDetails = !!r && (r.years != null || !!r.lastUsed || !!r.interest || !!r.evidence);
                      const open = !!r && (details.has(s.id) || hasDetails);
                      return (
                        <li key={s.id} className={`border-t border-slate-100 px-4 py-2 first:border-t-0 ${r ? "bg-brand-50/40" : ""}`}>
                          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium text-slate-900">
                                {s.name}
                                {s.status === "Retired" ? <span className="ml-1.5 font-normal text-slate-400">(retired)</span> : null}
                              </div>
                              {s.description && g.domain !== "LNG" ? <div className="text-[11px] leading-snug text-slate-500">{s.description}</div> : null}
                              {expected.has(s.id) ? (
                                <div className={`text-[11px] leading-snug ${r && r.level >= expected.get(s.id)! ? "text-emerald-700" : "text-amber-700"}`}>
                                  Core skill of your role{roles.length === 1 ? "" : "s"} · clients expect level {expected.get(s.id)} or above
                                </div>
                              ) : null}
                            </div>
                            <div className="flex min-w-0 items-center gap-2 sm:shrink-0">
                              <div className="flex shrink-0 gap-1" role="group" aria-label={`Level for ${s.name}`}>
                                {SKILL_LEVELS.map((l) => (
                                  <button
                                    key={l.level}
                                    type="button"
                                    aria-pressed={r?.level === l.level}
                                    aria-label={`${s.name}: ${l.level}, ${l.label}`}
                                    title={`${l.level} · ${g.domain === "LNG" ? LANGUAGE_LEVELS[l.level] : l.label}${r?.level === l.level ? " (click to clear)" : ""}`}
                                    onClick={() => setLevel(s.id, l.level)}
                                    className={`h-9 w-9 rounded-md border text-xs font-semibold sm:h-7 sm:w-7 tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
                                      r && l.level <= r.level
                                        ? "border-brand-600 bg-brand-600 text-white"
                                        : "border-slate-300 bg-white text-slate-500 hover:border-brand-400 hover:text-brand-700"
                                    }`}
                                  >
                                    {l.level}
                                  </button>
                                ))}
                              </div>
                              <span className="min-w-0 truncate text-[11px] font-medium text-slate-700 sm:w-[5.5rem]">
                                {r ? (g.domain === "LNG" ? LANGUAGE_LEVELS[r.level] : levelLabel(r.level)) : <span className="font-normal text-slate-400">Not rated</span>}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleDetails(s.id)}
                                disabled={!r || hasDetails}
                                aria-expanded={open}
                                className="ml-auto w-12 shrink-0 py-2 text-right text-[11px] font-medium text-brand-700 hover:underline disabled:invisible sm:ml-0 sm:py-0"
                              >
                                {open ? "Hide" : "Details"}
                              </button>
                            </div>
                          </div>
                          {open && r ? (
                            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[5.5rem_11rem_10rem_minmax(0,1fr)]">
                              <input
                                type="number"
                                min={0}
                                max={MAX_SKILL_YEARS}
                                step={0.5}
                                value={r.years ?? ""}
                                onChange={(e) => patch(s.id, { years: e.target.value === "" ? null : Math.max(0, Math.min(MAX_SKILL_YEARS, Number(e.target.value))) })}
                                aria-label={`Years of experience in ${s.name}`}
                                placeholder="Years"
                                className={FIELD}
                              />
                              <select
                                value={r.lastUsed}
                                onChange={(e) => patch(s.id, { lastUsed: e.target.value as LastUsed | "" })}
                                aria-label={`Last used ${s.name}`}
                                className={FIELD}
                              >
                                <option value="">Last used…</option>
                                {Object.entries(LAST_USED).map(([k, label]) => (
                                  <option key={k} value={k}>{label}</option>
                                ))}
                              </select>
                              <select
                                value={r.interest}
                                onChange={(e) => patch(s.id, { interest: e.target.value as Interest | "" })}
                                aria-label={`Interest in ${s.name}`}
                                className={FIELD}
                              >
                                <option value="">Interest…</option>
                                {Object.entries(INTEREST).map(([k, label]) => (
                                  <option key={k} value={k}>{label}</option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={r.evidence}
                                maxLength={MAX_SKILL_EVIDENCE}
                                onChange={(e) => patch(s.id, { evidence: e.target.value })}
                                aria-label={`Evidence for ${s.name}`}
                                placeholder="Evidence: project, client, deliverable or certification"
                                className={`${FIELD} col-span-2 min-w-0 sm:col-span-1`}
                              />
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                  )}
                </section>
                );
              })}
            </div>
          )}

          {/* Stays at the bottom of the screen while the list scrolls. */}
          <div className="sticky bottom-3 z-20 mt-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-white/95 px-4 py-2 shadow-md backdrop-blur sm:py-2.5">
            <span className={`min-w-0 flex-1 text-xs ${error ? "text-rose-600" : "text-slate-600"}`} role="status">
              {error
                ? error
                : changes > 0
                  ? `${changes} change${changes === 1 ? "" : "s"} not saved yet`
                  : justSaved
                    ? "Saved. Thank you."
                    : updatedOn
                      ? `${roles.length} role${roles.length === 1 ? "" : "s"} · ${ratedCount} skill${ratedCount === 1 ? "" : "s"} rated · saved ${formatHumanDate(updatedOn)}`
                      : "Pick your roles, then click a number to rate a skill."}
            </span>
            {changes > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setRatings(saved);
                  setRoles(savedRoles);
                  if (savedRoles.length === 0 && view === "roles") setView("all");
                  touch();
                }}
                disabled={busy}
                className="shrink-0 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Discard
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy || changes === 0}
              className="shrink-0 rounded-md bg-brand-600 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 max-sm:min-h-9"
            >
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function StepMark({ n }: { n: number }) {
  return (
    <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 align-[-3px] text-[11px] font-semibold tabular-nums text-white">
      {n}
    </span>
  );
}

function LevelMark({ level }: { level: number }) {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-brand-600 text-[11px] font-semibold tabular-nums text-white">
      {level}
    </span>
  );
}
