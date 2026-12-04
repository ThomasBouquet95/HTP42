import { notFound, redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { loadRetributionData } from "@/lib/retribution-server";
import { ProjectSetupClient } from "./setup-client";

export const dynamic = "force-dynamic";

export default async function ProjectRetributionPage({ params }: { params: Promise<{ projectId: string }> }) {
  const access = await requireAdminPage("retribution");
  if (!access) redirect("/admin");
  const { projectId } = await params;
  const data = await loadRetributionData();
  const project = data.projects.find((p) => p.id === projectId);
  if (!project) notFound();
  const departments = data.clients.find((c) => c.id === project.clientId)?.structure.departments ?? [];
  const clientOwnerId = data.clients.find((c) => c.id === project.clientId)?.structure.ownerId ?? "";

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <ProjectSetupClient
        project={project}
        people={data.people}
        departments={departments}
        clientOwnerId={clientOwnerId}
        canEdit={access.canEdit}
      />
    </main>
  );
}
