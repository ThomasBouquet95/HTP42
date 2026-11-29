"use client";

import { useState } from "react";
import { AdminInvoicesClient } from "./invoices-client";
import { VendorInvoicesClient } from "../vendor-invoices/vendor-invoices-client";
import type { MemberInvoiceRecord, VendorInvoiceRecord } from "@/lib/airtable";

type Tab = "member" | "automated";

// The Finance → Invoices hub. One place for every invoice the firm handles:
// member-submitted invoices (from the network) and automated vendor invoices
// (imported from the billing mailbox). A segmented control switches between
// the two; each keeps its own full table + actions.
export function InvoicesTabsClient({
  memberInvoices,
  paymentByInvoiceId,
  vendorInvoices,
  paymentCodeById,
  paymentStatusById,
  mailbox,
  projectCode,
  initialSearch,
}: {
  memberInvoices: MemberInvoiceRecord[];
  paymentByInvoiceId: Record<string, { id: string; code: string; status: string }>;
  vendorInvoices: VendorInvoiceRecord[];
  paymentCodeById: Record<string, string>;
  paymentStatusById: Record<string, string>;
  mailbox: string;
  projectCode: string;
  initialSearch?: string;
}) {
  const [tab, setTab] = useState<Tab>("member");
  // "Needs review" = an automated invoice not yet turned into a payment
  // (status is derived from the linked payment, so no payment = needs review).
  const needsReview = vendorInvoices.filter((i) => !i.paymentId).length;

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Invoice type"
        className="no-scrollbar inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-slate-100 p-0.5"
      >
        <TabButton active={tab === "member"} onClick={() => setTab("member")}>
          Member invoices
          <Count>{memberInvoices.length}</Count>
        </TabButton>
        <TabButton active={tab === "automated"} onClick={() => setTab("automated")}>
          Automated invoices
          {needsReview > 0 ? (
            <span className="ml-1.5 inline-flex items-center rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800">
              {needsReview}
            </span>
          ) : (
            <Count>{vendorInvoices.length}</Count>
          )}
        </TabButton>
      </div>

      {tab === "member" ? (
        <AdminInvoicesClient
          invoices={memberInvoices}
          paymentByInvoiceId={paymentByInvoiceId}
          initialSearch={initialSearch}
        />
      ) : (
        <VendorInvoicesClient
          invoices={vendorInvoices}
          paymentCodeById={paymentCodeById}
          paymentStatusById={paymentStatusById}
          mailbox={mailbox}
          projectCode={projectCode}
        />
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
        active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

function Count({ children }: { children: React.ReactNode }) {
  return <span className="ml-1.5 text-[11px] text-slate-400">{children}</span>;
}
