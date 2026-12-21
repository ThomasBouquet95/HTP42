// Server-only helpers for the Fulll reconciliation: load the candidate invoice
// pool once, and resolve an invoice's live PDF. Kept out of the pure logic
// (reconciliation.ts) and the store (reconciliation-store.ts) so routes share
// one implementation. NEVER import this from a client component.

import { getPaymentById, listAllInvoices, listAllMembers, listPayments, listProjects, listVendorInvoices } from "./airtable";
import { DEFAULT_FX_TO_EUR } from "./fx";
import { buildCandidates } from "./reconciliation-store";
import type { ReconCandidate } from "./reconciliation";

// All stored invoices (member + vendor) as reconciliation candidates, with
// member amounts converted to EUR via their project FX. Member candidates also
// carry the member's company names (legal entity / billing company) as aliases,
// since a bank libellé often shows the company, not the person.
export async function loadReconCandidates(): Promise<ReconCandidate[]> {
  const [members, vendors, projects, memberRecords, payments] = await Promise.all([
    listAllInvoices(),
    listVendorInvoices(),
    listProjects(),
    listAllMembers(),
    listPayments(),
  ]);
  const memberById = new Map(memberRecords.map((m) => [m.id, m]));
  const projectById = new Map(projects.map((p) => [p.id, p]));
  // Payments that mirror an imported vendor invoice are already in the pool.
  const vendorPaymentIds = new Set(vendors.map((v) => v.paymentId).filter(Boolean));
  const fxByProjectCode = new Map<string, number>();
  for (const p of projects) if (p.fxToEur && p.fxToEur > 0) fxByProjectCode.set(p.projectCode, p.fxToEur);
  // member code → extra names the bank statement might use.
  const aliasesByMemberCode = new Map<string, string[]>();
  for (const m of memberRecords) {
    const names = [m.legalEntity, m.billingCompanyName].map((s) => (s || "").trim()).filter(Boolean);
    if (names.length) aliasesByMemberCode.set(m.memberCode, names);
  }
  return buildCandidates({
    memberInvoices: members.map((m) => ({
      id: m.id, memberName: m.memberName, invoiceCode: m.invoiceCode, amount: m.amount,
      currency: m.currency, submissionDate: m.submissionDate, projectCode: m.projectCode, pdf: m.pdf, status: m.status,
      aliases: aliasesByMemberCode.get(m.memberCode) ?? [],
      invoiceNumber: m.extracted?.invoiceNumber ?? "",
    })),
    // Invoices that exist only on a payment: an admin recorded the payment and
    // uploaded the PDF there, without a member submission in the portal.
    payments: payments
      .filter(
        (p) =>
          p.direction === "Outflow" &&
          p.paymentStatus !== "Rejected" &&
          p.paymentStatus !== "Canceled" &&
          p.memberInvoiceRecordIds.length === 0 &&
          !vendorPaymentIds.has(p.id),
      )
      .map((p) => {
        const member = memberById.get(p.memberRecordIds[0] ?? "");
        const currency = p.invoiceCurrency || "EUR";
        const eur =
          p.invoiceValueEur ??
          (p.invoiceValue == null
            ? null
            : currency === "EUR"
              ? p.invoiceValue
              : p.invoiceValue * (p.fxRateToEur && p.fxRateToEur > 0 ? p.fxRateToEur : DEFAULT_FX_TO_EUR[currency] ?? 1));
        return {
          id: p.id,
          beneficiary: p.beneficiary,
          memberName: member?.fullName ?? "",
          aliases: member ? aliasesByMemberCode.get(member.memberCode) ?? [] : [],
          invoiceReference: p.invoiceReference,
          projectCode: projectById.get(p.projectRecordIds[0] ?? "")?.projectCode ?? "",
          amountEur: eur,
          dateIso: p.paymentDate ?? p.invoiceDate,
          pdf: p.invoicePdf ? { url: p.invoicePdf.url, filename: p.invoicePdf.filename } : null,
        };
      }),
    vendorInvoices: vendors.map((v) => ({
      id: v.id, vendor: v.vendor, invoiceNumber: v.invoiceNumber, amountEur: v.amountEur, amount: v.amount,
      currency: v.currency, invoiceDate: v.invoiceDate, pdf: v.pdf, status: v.status,
    })),
    fxByProjectCode,
    defaultFx: (cur) => DEFAULT_FX_TO_EUR[cur] ?? 1,
  });
}

export type ResolvedPdf = { url: string; filename: string; label: string };

// Resolve one invoice's current PDF (attachment URLs expire, so fetch fresh).
export async function resolveInvoicePdf(
  kind: "member" | "vendor" | "payment",
  id: string,
): Promise<ResolvedPdf | null> {
  if (kind === "payment") {
    const p = await getPaymentById(id);
    // Same scope as the candidate pool: only supplier-side payments that hold
    // their own invoice. Anything else on the Payments page (client receipts,
    // rejected or canceled lines) is not reachable from reconciliation.
    if (
      !p?.invoicePdf ||
      p.direction !== "Outflow" ||
      p.paymentStatus === "Rejected" ||
      p.paymentStatus === "Canceled" ||
      p.memberInvoiceRecordIds.length > 0
    ) {
      return null;
    }
    return {
      url: p.invoicePdf.url,
      filename: p.invoicePdf.filename || "invoice.pdf",
      label: p.beneficiary || p.invoiceReference || "invoice",
    };
  }
  if (kind === "member") {
    const inv = (await listAllInvoices()).find((i) => i.id === id);
    if (!inv?.pdf) return null;
    return { url: inv.pdf.url, filename: inv.pdf.filename || "invoice.pdf", label: inv.memberName || inv.invoiceCode || "invoice" };
  }
  const inv = (await listVendorInvoices()).find((i) => i.id === id);
  if (!inv?.pdf) return null;
  return { url: inv.pdf.url, filename: inv.pdf.filename || "invoice.pdf", label: inv.vendor || inv.invoiceNumber || "invoice" };
}
