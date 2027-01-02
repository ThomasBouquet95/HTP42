import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { getMemberById } from "@/lib/airtable";
import { listSkillCatalog } from "@/lib/skills-catalog-store";
import { parseSkillRatings } from "@/lib/skills-framework";
import { PageHeader } from "@/components/page-header";
import { SkillRatingsEditor } from "@/components/skill-ratings-editor";
import { SkillRatingsSummary } from "@/components/skill-ratings-summary";

export const dynamic = "force-dynamic";

// An admin completes or corrects one member's ratings on the skills framework.
export default async function AdminMemberSkillsPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireAdminPage("members");
  if (!access) redirect("/admin");
  const { id } = await params;
  if (!/^rec[A-Za-z0-9]{14}$/.test(id)) notFound();
  const [member, catalog] = await Promise.all([getMemberById(id), listSkillCatalog()]);
  if (!member) notFound();
  const stored = parseSkillRatings(member.skillRatings);
  const name = member.fullName || member.memberCode;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <Link href="/admin/skills" className="text-xs font-medium text-brand-700 hover:underline">
        ← Skills
      </Link>
      <PageHeader className="mt-2" title={`Roles and skills of ${name}`} subtitle={`· ${member.memberCode}${member.title ? ` · ${member.title}` : ""}`} />
      {access.canEdit ? (
        <>
          <p className="-mt-2 mb-4 max-w-3xl text-xs text-slate-500">
            {stored.updatedOn
              ? `Last saved ${stored.updatedBy === "team" ? "by the team" : "by the member"}. Your changes replace the ratings and are marked as made by the team.`
              : "This member has not rated any skill yet. What you save is marked as entered by the team."}
          </p>
          <SkillRatingsEditor
            catalog={catalog}
            initial={stored.ratings}
            initialRoles={stored.roles}
            initialUpdatedOn={stored.updatedOn}
            saveUrl={`/api/admin/members/${id}/skill-ratings`}
          />
        </>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <SkillRatingsSummary json={member.skillRatings} catalogById={new Map(catalog.map((s) => [s.id, s]))} />
        </div>
      )}
    </main>
  );
}
