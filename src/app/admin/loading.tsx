// Instant placeholder for any admin page: title, toolbar and a table frame,
// matching the real layout so the page doesn't jump when the data arrives.
export default function Loading() {
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="mb-4 flex items-baseline gap-3">
        <div className="h-5 w-32 animate-pulse rounded bg-slate-200" />
        <div className="h-3 w-20 animate-pulse rounded bg-slate-100" />
      </div>
      <div className="mb-4 flex items-center gap-2">
        <div className="h-9 flex-1 animate-pulse rounded-md bg-slate-100" />
        <div className="h-9 w-28 animate-pulse rounded-md bg-slate-100" />
      </div>
      <div className="overflow-hidden rounded-lg border border-slate-200">
        <div className="h-9 bg-slate-50" />
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 border-t border-slate-100 px-3 py-3">
            <div className="h-3 w-44 animate-pulse rounded bg-slate-100" />
            <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
            <div className="h-3 w-20 animate-pulse rounded bg-slate-100" />
            <div className="ml-auto h-3 w-16 animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </main>
  );
}
