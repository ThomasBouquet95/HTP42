import { describe, expect, it } from "vitest";
import { searchMember, searchTerms } from "./member-search";
import {
  ROLE_PROFILES,
  SKILL_DOMAINS,
  roleSkillLevels,
  cleanSkillRatings,
  isSkillId,
  mergeCatalog,
  nextSkillId,
  parseSkillRatings,
  ratedSkills,
  seedCatalog,
  serializeSkillRatings,
  skillSearchFields,
  type SkillRatings,
} from "./skills-framework";

const catalog = seedCatalog();
const byId = new Map(catalog.map((s) => [s.id, s]));
const ids = new Set(byId.keys());

describe("skills catalog", () => {
  it("holds the delivered 303 skills in 12 domains, with unique valid ids", () => {
    expect(catalog).toHaveLength(303);
    expect(ids.size).toBe(303);
    expect(catalog.every((s) => isSkillId(s.id) && s.name && s.category)).toBe(true);
    expect(new Set(catalog.map((s) => s.domain))).toEqual(new Set(SKILL_DOMAINS.map((d) => d.code)));
    expect(byId.get("PRG-04-02")?.name).toMatch(/^ADaM programming/);
  });

  it("lays the team's changes over the delivered catalog", () => {
    const merged = mergeCatalog(catalog, [
      { ...byId.get("CDM-01-01")!, name: "Protocol review", status: "Retired" },
      { id: "CDM-01-99", domain: "CDM", category: "Study start-up & database design", name: "New one", type: "Domain", description: "", status: "Active" },
      { id: "nonsense", domain: "XXX", category: "", name: "", type: "", description: "", status: "Active" },
    ]);
    expect(merged).toHaveLength(304);
    expect(merged[0]).toMatchObject({ id: "CDM-01-01", name: "Protocol review", status: "Retired" });
    expect(merged.findIndex((s) => s.id === "CDM-01-99")).toBe(merged.filter((s) => s.id.startsWith("CDM-01-")).length - 1);
  });

  it("numbers a new skill after the last one of its category, and a new category after the last category", () => {
    const lastInCategory = catalog.filter((s) => s.id.startsWith("CDM-01-")).length;
    expect(nextSkillId(catalog, "CDM", "study start-up & database design ")).toBe(`CDM-01-${String(lastInCategory + 1).padStart(2, "0")}`);
    const categories = new Set(catalog.filter((s) => s.domain === "CDM").map((s) => s.id.slice(0, 6))).size;
    expect(nextSkillId(catalog, "CDM", "Brand new category")).toBe(`CDM-${String(categories + 1).padStart(2, "0")}-01`);
  });
});

describe("roles", () => {
  it("point only at skills of the catalog, with levels 1 to 5", () => {
    expect(ROLE_PROFILES).toHaveLength(13);
    for (const r of ROLE_PROFILES) {
      expect(r.skills.length).toBeGreaterThan(0);
      for (const s of r.skills) {
        expect(ids.has(s.id), `${r.name} ${s.id}`).toBe(true);
        expect(s.minLevel).toBeGreaterThanOrEqual(1);
        expect(s.minLevel).toBeLessThanOrEqual(5);
      }
    }
  });

  it("give the core skills of the chosen roles, at the highest level expected", () => {
    expect(roleSkillLevels([]).size).toBe(0);
    const one = roleSkillLevels(["Biostatistician"]);
    expect(one.get("BST-01-01")).toBe(4);
    const two = roleSkillLevels(["Biostatistician", "Statistical Programmer (SAS)"]);
    expect(two.size).toBeGreaterThan(one.size);
    expect(two.get("PRG-01-01")).toBe(4);
  });
});

describe("skill ratings", () => {
  it("keeps valid ratings of known skills only", () => {
    const clean = cleanSkillRatings(
      {
        "PRG-04-02": { level: 4, years: "8.2", lastUsed: "C", interest: "W", evidence: "  Phase 3   ADaM lead " },
        "CDM-01-01": { level: 0 },
        "CDM-01-02": { level: 6 },
        "CDM-01-03": { level: 3, years: -2, lastUsed: "X", interest: null },
        "ZZZ-01-01": { level: 3 },
      },
      ids,
    );
    expect(clean).toEqual({
      "PRG-04-02": { level: 4, years: 8, lastUsed: "C", interest: "W", evidence: "Phase 3 ADaM lead" },
      "CDM-01-03": { level: 3, years: null, lastUsed: "", interest: "", evidence: "" },
    });
  });

  it("survives a round trip through storage, and bad stored values", () => {
    const ratings: SkillRatings = {
      "PRG-04-02": { level: 4, years: 8, lastUsed: "C", interest: "W", evidence: "Phase 3 ADaM lead" },
      "CDM-01-03": { level: 2, years: null, lastUsed: "", interest: "", evidence: "" },
    };
    const json = serializeSkillRatings(ratings, "2027-01-04", "member");
    expect(parseSkillRatings(json)).toEqual({ ratings, roles: [], updatedOn: "2027-01-04", updatedBy: "member" });
    expect(parseSkillRatings("")).toEqual({ ratings: {}, roles: [], updatedOn: "", updatedBy: "" });
    const withRoles = serializeSkillRatings(ratings, "2027-01-04", "team", ["Biostatistician", "Made-up role", "Clinical Data Manager / Lead", "Biostatistician"]);
    expect(parseSkillRatings(withRoles).roles).toEqual(["Clinical Data Manager / Lead", "Biostatistician"]);
    expect(parseSkillRatings("{oops").ratings).toEqual({});
    expect(parseSkillRatings('{"r":[1,2]}').ratings).toEqual({});
  });

  it("lists rated skills strongest first and skips skills no longer in the catalog", () => {
    const list = ratedSkills(
      {
        "CDM-01-03": { level: 2, years: null, lastUsed: "", interest: "", evidence: "" },
        "PRG-04-02": { level: 4, years: null, lastUsed: "", interest: "", evidence: "" },
        "CDM-09-09": { level: 5, years: null, lastUsed: "", interest: "", evidence: "" },
      },
      byId,
    );
    expect(list.map((x) => x.skill.id)).toEqual(["PRG-04-02", "CDM-01-03"]);
  });
});

describe("searching by framework skills", () => {
  const r = (level: 1 | 2 | 3 | 4 | 5, lastUsed: "" | "D" = "") => ({ level, years: null, lastUsed, interest: "" as const, evidence: "" });
  const score = (ratings: SkillRatings, query: string, minLevel = 1) =>
    searchMember(skillSearchFields(ratings, byId, minLevel), searchTerms(query));

  it("finds a member by a rated skill, and says at which level", () => {
    const hit = score({ "PRG-04-02": r(4) }, "adam");
    expect(hit?.reason?.label).toBe("Skill, Expert (4)");
    expect(hit?.reason?.snippet).toMatch(/ADaM programming/);
    expect(score({ "PRG-04-02": r(4) }, "pharmacokinetics")).toBeNull();
  });

  it("ranks a higher level first, and a dated skill a little lower", () => {
    const expert = score({ "PRG-04-02": r(4) }, "adam")!.score;
    const working = score({ "PRG-04-02": r(2) }, "adam")!.score;
    const dated = score({ "PRG-04-02": r(4, "D") }, "adam")!.score;
    expect(expert).toBeGreaterThan(working);
    expect(expert).toBeGreaterThan(dated);
    expect(dated).toBeGreaterThan(working);
  });

  it("tolerates typos, and reads the skill's keywords and domain", () => {
    expect(score({ "PRG-04-02": r(3) }, "adma programing")).not.toBeNull();
    expect(score({ "CDM-01-04": r(3) }, "data management")).not.toBeNull();
    const byName = score({ "CDM-01-04": r(3) }, "dmp")!.score;
    const byDomain = score({ "CDM-01-05": r(3) }, "clinical data management")!.score;
    expect(byName).toBeGreaterThan(byDomain / 3);
  });

  it("ignores skills under the minimum level asked for", () => {
    expect(score({ "PRG-04-02": r(2) }, "adam", 3)).toBeNull();
    expect(score({ "PRG-04-02": r(3) }, "adam", 3)).not.toBeNull();
  });
});
