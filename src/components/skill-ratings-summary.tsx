"use client";

import { useMemo, useState } from "react";
import {
  INTEREST,
  LANGUAGE_LEVELS,
  LAST_USED,
  SKILL_DOMAINS,
  domainName,
  levelLabel,
  parseSkillRatings,
  ratedSkills,
  type CatalogSkill,
  type RatedSkill,
} from "@/lib/skills-framework";
import { formatHumanDate } from "@/lib/dates";

const TONE: Record<number, string> = {
  5: "border-brand-600 bg-brand-600 text-white",
  4: "border-brand-600 bg-brand-600 text-white",
  3: "border-brand-300 bg-brand-50 text-brand-900",
  2: "border-slate-300 bg-white text-slate-700",
  1: "border-slate-200 bg-white text-slate-500",
};
const MARK: Record<number, string> = {
  5: "bg-white/25 text-white",
  4: "bg-white/25 text-white",
  3: "bg-brand-600 text-white",
  2: "bg-slate-200 text-slate-700",
  1: "bg-slate-100 text-slate-500",
};

function describe({ skill, rating }: RatedSkill): string {
  return [
    `${skill.name}: ${rating.level}, ${skill.domain === "LNG" ? LANGUAGE_LEVELS[rating.level] : levelLabel(rating.level)}`,
    rating.years != null ? `${rating.years} year${rating.years === 1 ? "" : "s"}` : "",
    rating.lastUsed ? LAST_USED[rating.lastUsed] : "",
    rating.interest ? INTEREST[rating.interest] : "",
    rating.evidence,
  ]
    .filter(Boolean)
    .join(" · ");
}

// Read-only view of a member's ratings on the skills framework, by domain,
// strongest first. Levels 3 and up show first; the rest on request.
export function SkillRatingsSummary({
  json,
  catalogById,
  editHref,
}: {
  json: string;
  catalogById: ReadonlyMap<string, CatalogSkill>;
  editHref?: string;
}) {
  const [all, setAll] = useState(false);
  const stored = useMemo(() => parseSkillRatings(json), [json]);
  const rated = useMemo(() => ratedSkills(stored.ratings, catalogById), [stored, catalogById]);
  const strong = rated.filter((x) => x.rating.level >= 3);
  // Someone with nothing at 3 or above still shows what they rated.
  const shown = all || strong.length === 0 ? rated : strong;
  const hidden = rated.length - shown.length;

  const edit = editHref ? (
    <a href={editHref} className="font-medium text-brand-700 hover:underline">
      {rated.length ? "Edit" : "Add ratings"}
    </a>
  ) : null;

  const roles = stored.roles.length ? (
    <div className="mb-2 gap-2 sm:flex">
      <div className="shrink-0 pt-0.5 text-[11px] text-slate-500 sm:w-44">Roles they can take</div>
      <div className="flex min-w-0 flex-wrap gap-1">
        {stored.roles.map((r) => (
          <span key={r} className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium leading-tight text-slate-800">
            {r}
          </span>
        ))}
      </div>
    </div>
  ) : null;

  if (rated.length === 0) {
    return (
      <div>
        {roles}
        <p className="text-xs text-slate-500">
          No skill rated on the framework yet. {edit}
        </p>
      </div>
    );
  }
  return (
    <div>
      {roles}
      <dl className="space-y-1.5">
        {SKILL_DOMAINS.filter((d) => shown.some((x) => x.skill.domain === d.code)).map((d) => (
          <div key={d.code} className="gap-2 sm:flex">
            <dt className="shrink-0 pt-0.5 text-[11px] text-slate-500 sm:w-44">{domainName(d.code)}</dt>
            <dd className="flex min-w-0 flex-wrap gap-1">
              {shown
                .filter((x) => x.skill.domain === d.code)
                .map((x) => (
                  <span
                    key={x.skill.id}
                    title={describe(x)}
                    className={`inline-flex max-w-full items-center gap-1 rounded border py-0.5 pl-0.5 pr-1.5 text-[11px] leading-tight ${TONE[x.rating.level]}`}
                  >
                    <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm text-[11px] font-semibold tabular-nums ${MARK[x.rating.level]}`}>
                      {x.rating.level}
                    </span>
                    <span className="truncate">{x.skill.name}</span>
                  </span>
                ))}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-[11px] text-slate-500">
        <span>
          {rated.length} rated{stored.updatedOn ? ` · updated ${formatHumanDate(stored.updatedOn)}` : ""}
          {stored.updatedBy === "team" ? " by the team" : ""}
        </span>
        {hidden > 0 || (all && strong.length > 0 && strong.length < rated.length) ? (
          <button type="button" onClick={() => setAll((v) => !v)} className="font-medium text-brand-700 hover:underline">
            {all ? "Show level 3 and up only" : `Show ${hidden} more below level 3`}
          </button>
        ) : null}
        {edit}
      </p>
    </div>
  );
}
