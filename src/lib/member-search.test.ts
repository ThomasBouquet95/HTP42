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

describe("forgiving search", () => {
  const person = fields({
    name: "Paul Fioole",
    skills: ["Clinical data platform architecture", "Machine learning & AI", "Program management (PMP)", "CDISC SDTM & ADaM programming"],
    title: "Biostatistician",
    intro: "Leads cloud migrations on AWS.",
  });
  const hit = (q: string) => searchMember(person, searchTerms(q));
  it("forgives typos", () => {
    expect(hit("archiitecrues")?.reason?.snippet).toMatch(/architecture/);
    expect(hit("managment")).not.toBeNull();
    expect(hit("biostatistican")).not.toBeNull();
    expect(hit("progamming")).not.toBeNull();
  });
  it("brings word forms together", () => {
    expect(hit("architect")).not.toBeNull();
    expect(hit("architectural")).not.toBeNull();
    expect(hit("managing")).not.toBeNull();
    expect(hit("statistics")).not.toBeNull();
  });
  it("finds related terms when the word itself is absent", () => {
    expect(hit("ml")?.reason?.snippet).toMatch(/Machine learning/);
    expect(hit("standards")?.reason?.snippet).toMatch(/CDISC/);
    expect(hit("cloud")).not.toBeNull();
    expect(hit("stats")).not.toBeNull();
  });
  it("ranks an exact match above a loose one", () => {
    const exact = searchMember(fields({ name: "A", skills: ["Architecture"] }), searchTerms("architecture"))!;
    const typo = searchMember(fields({ name: "B", skills: ["Architecture"] }), searchTerms("archiitecrues"))!;
    expect(exact.score).toBeGreaterThan(typo.score);
  });
  it("does not match unrelated or very short near-misses", () => {
    expect(hit("oncology")).toBeNull();
    expect(hit("sap")).toBeNull(); // not "sas"-like guessing on 3 letters
    expect(hit("marketing")).toBeNull();
    expect(hit("design")).toBeNull();
  });
});
