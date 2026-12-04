import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { loadRetributionData } from "@/lib/retribution-server";
import { RetributionOverview } from "./overview-client";

export const dynamic = "force-dynamic";

export default async function AdminRetributionPage() {
  const access = await requireAdminPage("retribution");
  if (!access) redirect("/admin");
  const data = await loadRetributionData();

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <RetributionOverview
        // Only what the lists show: the full per-project detail is on its own page.
        projects={data.projects.map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          client: p.clientName,
          type: p.type,
          kind: p.kind,
          status: p.status,
          startDate: p.startDate,
          configured: p.configured,
          warnings: (p.result?.warnings.length ?? 0) + p.fxWarnings.length,
          // The margin is only meaningful once the price is known: client day
          // rates for time & material, a contract amount for fixed price.
          marginKnown:
            p.kind === "tm"
              ? p.experts.length > 0 && p.experts.every((e) => e.clientRate != null)
              : p.kind === "fixed" && !!p.contractEur,
          projected: p.result?.projected ?? null,
          earned: p.result?.earned ?? null,
        }))}
        referrals={data.referrals}
        people={data.people}
        canEdit={access.canEdit}
      />
    </main>
  );
}
