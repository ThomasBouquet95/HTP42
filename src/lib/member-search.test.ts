import { describe, expect, it } from "vitest";
import { searchMember, searchTerms, type SearchField } from "./member-search";

const fields = (o: { name: string; skills?: string[]; title?: string; intro?: string }): SearchField[] => [
  { label: "", text: o.name, weight: 10 },
  ...(o.skills ?? []).map((s) => ({ label: "Skill", text: s, weight: 8 })),
  { label: "Title", text: o.title ?? "", weight: 6 },
  { label: "Description", text: o.intro ?? "", weight: 3 },
];

describe("member search", () => {
  it("splits words and keeps quoted phrases together", () => {
    expect(searchTerms('SAS "data management" ')).toEqual(["sas", "data management"]);
  });
  it("ignores case and accents", () => {
    expect(searchMember(fields({ name: "Hervé Marion" }), searchTerms("herve"))).not.toBeNull();
  });
  it("needs every word, across different fields", () => {
    const f = fields({ name: "A B", skills: ["SAS"], intro: "Ten years in oncology trials." });
    expect(searchMember(f, searchTerms("sas oncology"))).not.toBeNull();
    expect(searchMember(f, searchTerms("sas cardiology"))).toBeNull();
  });
  it("ranks a skill above a mention in the description and says where it matched", () => {
    const skill = searchMember(fields({ name: "A", skills: ["Biostatistics"] }), searchTerms("biostat"))!;
    const intro = searchMember(fields({ name: "B", intro: "Worked alongside biostatistics teams." }), searchTerms("biostat"))!;
    expect(skill.score).toBeGreaterThan(intro.score);
    expect(skill.reason).toEqual({ label: "Skill", snippet: "Biostatistics" });
    expect(intro.reason?.label).toBe("Description");
  });
  it("gives no reason when only the name matched", () => {
    expect(searchMember(fields({ name: "Jennifer Cubino" }), searchTerms("cubino"))?.reason).toBeNull();
  });
});
