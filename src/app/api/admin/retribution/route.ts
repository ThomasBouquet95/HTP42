import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminAction } from "@/lib/auth";
import { apiError, zodMessage } from "@/lib/errors";
import { allocationError, normalizeAllocations, type Allocation } from "@/lib/retribution-model";
import {
  deleteProjectSetup,
  deleteReferral,
  getProjectSetup,
  saveClientStructure,
  saveProjectSetup,
  saveReferral,
} from "@/lib/retribution-store";

export const runtime = "nodejs";

const recId = z.string().regex(/^rec[A-Za-z0-9]{14}$/);
const allocation = z.object({ memberId: recId, pct: z.number().positive().max(100) });
const allocations = z.array(allocation).max(3);
const shortId = z.string().regex(/^[A-Za-z0-9_-]{4,40}$/);

const schema = z.discriminatedUnion("action", [
  // Save a project's share assignments, client day rates and department.
  z.object({
    action: z.literal("project"),
    projectId: recId,
    departmentId: z.string().max(40).default(""),
    shares: z.object({
      selling: allocations.default([]),
      relationship: allocations.default([]),
      delivery: allocations.default([]),
      sourcing: allocations.default([]),
    }),
    sourcingByStaffing: z.record(recId, allocations).default({}),
    clientRates: z.record(recId, z.number().positive().max(100000)).default({}),
  }),
  z.object({ action: z.literal("project-clear"), projectId: recId }),
  // Assign a project to a client department (from the Clients page).
  z.object({ action: z.literal("project-department"), projectId: recId, departmentId: z.string().max(40) }),
  // Save a client's owner and departments.
  z.object({
    action: z.literal("client"),
    clientId: recId,
    ownerId: z.union([recId, z.literal("")]),
    departments: z
      .array(z.object({ id: shortId, name: z.string().trim().min(1).max(80), ownerId: z.union([recId, z.literal("")]) }))
      .max(40),
  }),
  z.object({
    action: z.literal("referral"),
    id: shortId,
    company: z.string().trim().min(1, "The company is required.").max(120),
    client: z.string().trim().max(120).default(""),
    description: z.string().max(2000).default(""),
    date: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("")]).default(""),
    contractValueEur: z.number().nonnegative().max(1e9),
    feePct: z.number().nonnegative().max(100),
    receivedEur: z.number().nonnegative().max(1e9).default(0),
    shares: z.object({ sourcing: allocations.default([]), selling: allocations.default([]) }),
  }),
  z.object({ action: z.literal("referral-delete"), id: shortId }),
]);

function checkShares(shares: Record<string, Allocation[]>): string | null {
  for (const [key, list] of Object.entries(shares)) {
    const err = allocationError(list);
    if (err) return `${key}: ${err}`;
  }
  return null;
}

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  const d = parsed.data;

  // Ownership and departments belong to the Clients page; everything else to Retribution.
  const page = d.action === "client" || d.action === "project-department" ? "clients" : "retribution";
  const session = await requireAdminAction(page, "edit");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const by = session.fullName || session.memberCode;

  try {
    if (d.action === "project") {
      const err = checkShares({ ...d.shares, ...d.sourcingByStaffing });
      if (err) return NextResponse.json({ error: err }, { status: 400 });
      const sourcingByStaffing: Record<string, Allocation[]> = {};
      for (const [k, v] of Object.entries(d.sourcingByStaffing)) {
        const n = normalizeAllocations(v);
        if (n.length) sourcingByStaffing[k] = n;
      }
      await saveProjectSetup(
        d.projectId,
        {
          departmentId: d.departmentId || undefined,
          shares: {
            selling: normalizeAllocations(d.shares.selling),
            relationship: normalizeAllocations(d.shares.relationship),
            delivery: normalizeAllocations(d.shares.delivery),
            sourcing: normalizeAllocations(d.shares.sourcing),
          },
          sourcingByStaffing,
          clientRates: d.clientRates,
        },
        by,
      );
    } else if (d.action === "project-clear") {
      await deleteProjectSetup(d.projectId);
    } else if (d.action === "project-department") {
      // Read this project's own document (throws if the read fails), so the
      // shares already saved are carried over untouched.
      const current = (await getProjectSetup(d.projectId)) ?? { shares: {} };
      await saveProjectSetup(d.projectId, { ...current, departmentId: d.departmentId || undefined }, by);
    } else if (d.action === "client") {
      if (new Set(d.departments.map((x) => x.name.toLowerCase())).size !== d.departments.length) {
        return NextResponse.json({ error: "Two departments have the same name." }, { status: 400 });
      }
      await saveClientStructure(d.clientId, { ownerId: d.ownerId, departments: d.departments }, by);
    } else if (d.action === "referral") {
      const err = checkShares(d.shares);
      if (err) return NextResponse.json({ error: err }, { status: 400 });
      await saveReferral(
        {
          id: d.id,
          company: d.company,
          client: d.client,
          description: d.description,
          date: d.date,
          contractValueEur: d.contractValueEur,
          feePct: d.feePct,
          receivedEur: d.receivedEur,
          shares: { sourcing: normalizeAllocations(d.shares.sourcing), selling: normalizeAllocations(d.shares.selling) },
        },
        by,
      );
    } else {
      await deleteReferral(d.id);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiError(e, "save the retribution setup");
  }
}
