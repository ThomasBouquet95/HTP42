// Saving a member's ratings on the skills framework. Server-only.

import { setMemberSkillRatings } from "./airtable";
import { listSkillCatalog } from "./skills-catalog-store";
import { cleanRoles, cleanSkillRatings, serializeSkillRatings, type SkillRatings } from "./skills-framework";

// Roles and ratings are replaced as a whole. Anything that is not a valid rating of a
// skill in the catalog is dropped. Returns what was stored.
export async function saveSkillRatings(
  memberRecordId: string,
  input: unknown,
  rolesInput: unknown,
  by: "member" | "team",
): Promise<{ ratings: SkillRatings; roles: string[]; updatedOn: string }> {
  const catalog = await listSkillCatalog();
  const ratings = cleanSkillRatings(input, new Set(catalog.map((s) => s.id)));
  const roles = cleanRoles(rolesInput);
  const updatedOn = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  await setMemberSkillRatings(memberRecordId, serializeSkillRatings(ratings, updatedOn, by, roles));
  return { ratings, roles, updatedOn };
}
