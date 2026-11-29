export const dynamic = "force-dynamic";

// Partner space — intentionally blank for now. A placeholder so the nav entry
// (between Projects and Tasks) and its access tier are in place; content to
// follow.
export default function PartnerPage() {
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <h1 className="text-lg font-semibold text-slate-900">Partner</h1>
      <p className="mt-1 text-sm text-slate-500">
        Your partner space. Nothing here yet — content coming soon.
      </p>

      <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-16 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M8 11.5 10.2 9.3a1.6 1.6 0 0 1 2.3 0l3.3 3.3a1.3 1.3 0 0 1-1.9 1.8l-.6-.6" />
            <path d="M12.5 10.5 10 13a1.3 1.3 0 0 1-1.9-1.8L11 8.3a2 2 0 0 1 1.6-.6l2.9.3L21 9" />
            <path d="M3 9l2.5-.8L9 11" />
          </svg>
        </div>
        <p className="mt-3 text-sm font-medium text-slate-700">Partner space</p>
        <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
          This page is reserved for partner tools and views. We&rsquo;ll fill it in next.
        </p>
      </div>
    </main>
  );
}
