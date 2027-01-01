// Saving a member's ratings on the skills framework. Server-only.

import { setMemberSkillRatings } from "./airtable";
import { listSkillCatalog } from "./skills-catalog-store";
import { cleanSkillRatings, serializeSkillRatings, type SkillRatings } from "./skills-framework";

// Ratings are replaced as a whole. Anything that is not a valid rating of a
// skill in the catalog is dropped. Returns what was stored.
export async function saveSkillRatings(
  memberRecordId: string,
  input: unknown,
  by: "member" | "team",
): Promise<{ ratings: SkillRatings; updatedOn: string }> {
  const catalog = await listSkillCatalog();
  const ratings = cleanSkillRatings(input, new Set(catalog.map((s) => s.id)));
  const updatedOn = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  await setMemberSkillRatings(memberRecordId, serializeSkillRatings(ratings, updatedOn, by));
  return { ratings, updatedOn };
}
