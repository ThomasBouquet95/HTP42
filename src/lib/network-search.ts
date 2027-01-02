// The search behind the network lists (admin Members, Partner network): one
// place that says what is read about a member and how much each part counts.
// Client-safe.

import { searchMember, type SearchHit } from "./member-search";
import { skillSearchFields, type CatalogSkill, type SkillRatings } from "./skills-framework";

export type SearchableMember = {
  fullName: string;
  memberCode: string;
  skills: string[];
  title: string;
  introduction: string;
  legalEntity: string;
  availability: string;
  availabilityComment: string;
  email: string;
  role: string;
  networkLevel: string;
  country: string;
};

// Null when the member does not match. `minLevel` (0 = any) asks for framework
// skills at that level or above: with words typed, every word must be found in
// such a skill; with nothing typed, the member must have at least one.
export function searchNetworkMember(
  m: SearchableMember,
  ratings: SkillRatings,
  roles: string[],
  projects: { code: string; name: string }[],
  terms: string[],
  catalogById: ReadonlyMap<string, CatalogSkill>,
  minLevel: number,
): SearchHit | null {
  const skillFields = skillSearchFields(ratings, catalogById, Math.max(1, minLevel));
  if (minLevel > 0) {
    if (skillFields.length === 0) return null;
    if (terms.length && !searchMember(skillFields, terms)) return null;
  }
  if (terms.length === 0) return { score: 0, reason: null };
  return searchMember(
    [
      { label: "", text: m.fullName, weight: 10 },
      { label: "", text: m.memberCode, weight: 10 },
      ...roles.map((r) => ({ label: "Role", text: r, weight: 9 })),
      ...skillFields,
      ...m.skills.map((s) => ({ label: "Skill", text: s, weight: 8 })),
      { label: "Title", text: m.title, weight: 6 },
      ...projects.map((p) => ({ label: "Project", text: `${p.code} ${p.name}`, weight: 4 })),
      { label: "Description", text: m.introduction, weight: 3 },
      { label: "Legal entity", text: m.legalEntity, weight: 2 },
      { label: "Availability", text: `${m.availability} ${m.availabilityComment}`.trim(), weight: 2 },
      { label: "", text: `${m.email} ${m.role} ${m.networkLevel} ${m.country}`, weight: 2 },
    ],
    terms,
  );
}

export const SKILL_LEVEL_FILTER = [
  { value: "2", label: "Skill level 2+ (Working)" },
  { value: "3", label: "Skill level 3+ (Practitioner)" },
  { value: "4", label: "Skill level 4+ (Expert)" },
  { value: "5", label: "Skill level 5 (Authority)" },
];
