// Shown instantly while a Partner part loads its lists.
export default function Loading() {
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="h-5 w-28 animate-pulse rounded bg-slate-200" />
      <div className="mt-4 flex gap-5 border-b border-slate-200 pb-2">
        <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
      </div>
      <div className="mt-4 h-9 animate-pulse rounded-md bg-slate-100" />
      <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
        <div className="h-9 bg-slate-50" />
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 border-t border-slate-100 px-3 py-2.5">
            <div className="h-7 w-7 animate-pulse rounded-full bg-slate-100" />
            <div className="h-3 w-40 animate-pulse rounded bg-slate-100" />
            <div className="ml-auto h-3 w-24 animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </main>
  );
}
