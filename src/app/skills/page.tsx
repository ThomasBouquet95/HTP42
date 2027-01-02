import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getMemberById } from "@/lib/airtable";
import { listSkillCatalogSafe } from "@/lib/skills-catalog-store";
import { parseSkillRatings } from "@/lib/skills-framework";
import { PageHeader } from "@/components/page-header";
import { SkillRatingsEditor } from "@/components/skill-ratings-editor";

export const dynamic = "force-dynamic";

// Every user rates their own skills on the HTP42 skills framework.
export default async function MySkillsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const [me, catalog] = await Promise.all([getMemberById(session.sub), listSkillCatalogSafe()]);
  if (!me) redirect("/login");
  const stored = parseSkillRatings(me.skillRatings);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <PageHeader title="Your roles and skills" />
      <p className="-mt-2 mb-4 max-w-3xl text-xs text-slate-500">
        Tell us which roles you can take, then rate your skills on the same 1 to 5 scale as everyone in the network.
        The team uses both to find the right people for a mission. Rate only what you have: most people rate 25 to 60
        skills. Years, last use, interest and evidence are optional.
      </p>
      <SkillRatingsEditor catalog={catalog} initial={stored.ratings} initialRoles={stored.roles} initialUpdatedOn={stored.updatedOn} saveUrl="/api/skills" />
    </main>
  );
}
