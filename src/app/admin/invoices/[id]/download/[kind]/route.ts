import { NextResponse } from "next/server";
import { requireAdminAction } from "@/lib/auth";
import { env } from "@/lib/env";
import { getInvoiceById, listAllTimesheets } from "@/lib/airtable";
import { generateTimesheetSummaryPdf } from "@/lib/timesheet-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Direct downloads for a submitted member invoice, linked from the Slack note
// in #payments so finance gets both documents in one click each:
//   /admin/invoices/<id>/download/invoice     the PDF the consultant uploaded
//   /admin/invoices/<id>/download/timesheets  a summary PDF of the weeks it covers
// Admin-only. Someone who isn't signed in is sent to the sign-in page.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; kind: string }> },
) {
  const session = await requireAdminAction("invoices", "view");
  if (!session) return NextResponse.redirect(`${env.appUrl}/login`);

  const { id, kind } = await params;
  if (!/^rec[A-Za-z0-9]{14}$/.test(id) || (kind !== "invoice" && kind !== "timesheets")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const invoice = await getInvoiceById(id);
  if (!invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });

  const safe = (name: string) => name.replace(/[^\w.\- ]+/g, "_");
  const pdfResponse = (bytes: Buffer, filename: string) =>
    new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safe(filename)}"`,
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, no-store",
      },
    });

  if (kind === "invoice") {
    if (!invoice.pdf) return NextResponse.json({ error: "No PDF on this invoice." }, { status: 404 });
    // Fetched fresh each time: Airtable attachment links expire.
    const res = await fetch(invoice.pdf.url);
    if (!res.ok) return NextResponse.json({ error: "Could not fetch the PDF." }, { status: 502 });
    return pdfResponse(
      Buffer.from(await res.arrayBuffer()),
      invoice.pdf.filename || `invoice-${invoice.invoiceCode || id}.pdf`,
    );
  }

  const covered = new Set(invoice.coveredTimesheetIds);
  const timesheets = (await listAllTimesheets())
    .filter((t) => covered.has(t.id))
    .sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? ""));
  if (timesheets.length === 0) {
    return NextResponse.json({ error: "No timesheets are linked to this invoice." }, { status: 404 });
  }
  const who = invoice.memberName || invoice.memberCode;
  const pdf = await generateTimesheetSummaryPdf(
    {
      memberName: who,
      memberCode: invoice.memberCode,
      comment: invoice.comment,
      staffingCode: invoice.staffingCode,
      projectCode: invoice.projectCode,
      projectName: invoice.projectName,
      subtitle: `Timesheets covered by the invoice from ${who} (${invoice.memberCode}).`,
    },
    timesheets.map((t) => ({
      timesheetCode: t.timesheetCode,
      staffingCode: t.staffingCode,
      projectCode: t.projectCode,
      projectName: t.projectName,
      startDate: t.startDate,
      endDate: t.endDate,
      submissionDate: t.submissionDate,
      totalHours: t.totalHours,
      monday: t.monday,
      tuesday: t.tuesday,
      wednesday: t.wednesday,
      thursday: t.thursday,
      friday: t.friday,
    })),
  );
  return pdfResponse(pdf, `timesheets-${invoice.staffingCode || invoice.projectCode || id}.pdf`);
}
