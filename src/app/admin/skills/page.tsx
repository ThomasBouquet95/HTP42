import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { PageTabs, NETWORK_TABS } from "@/components/page-tabs";
import { listAllMembers } from "@/lib/airtable";
import { listSkillCatalog } from "@/lib/skills-catalog-store";
import { SKILL_DOMAINS, domainName, parseSkillRatings } from "@/lib/skills-framework";
import { SkillsAdminClient, type MemberSkillsRow } from "./skills-client";

export const dynamic = "force-dynamic";

export default async function AdminSkillsPage() {
  // Part of the Network pages: follows the Members page permission.
  const access = await requireAdminPage("members");
  if (!access) redirect("/admin");

  const [members, catalog] = await Promise.all([listAllMembers(), listSkillCatalog()]);
  const known = new Set(catalog.map((s) => s.id));

  // How many people rated each skill, and how many at level 3 or above.
  const coverage: Record<string, { rated: number; strong: number }> = {};
  const rows: MemberSkillsRow[] = [];
  for (const m of members) {
    if (m.status === "Inactive") continue;
    const stored = parseSkillRatings(m.skillRatings);
    const perDomain = new Map<string, number>();
    let rated = 0;
    let strong = 0;
    for (const [id, r] of Object.entries(stored.ratings)) {
      if (!known.has(id)) continue;
      rated += 1;
      if (r.level >= 3) strong += 1;
      const c = (coverage[id] ??= { rated: 0, strong: 0 });
      c.rated += 1;
      if (r.level >= 3) c.strong += 1;
      perDomain.set(id.slice(0, 3), (perDomain.get(id.slice(0, 3)) ?? 0) + 1);
    }
    rows.push({
      id: m.id,
      name: m.fullName || m.memberCode,
      code: m.memberCode,
      title: m.title,
      level: m.networkLevel || "Guest",
      rated,
      strong,
      roles: stored.roles,
      topDomains: SKILL_DOMAINS.filter((d) => perDomain.has(d.code))
        .sort((a, b) => perDomain.get(b.code)! - perDomain.get(a.code)!)
        .slice(0, 3)
        .map((d) => domainName(d.code)),
      updatedOn: stored.updatedOn,
      updatedBy: stored.updatedBy,
    });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name));

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <PageTabs tabs={NETWORK_TABS} />
      <SkillsAdminClient initialCatalog={catalog} coverage={coverage} members={rows} canEdit={access.canEdit} />
    </main>
  );
}
