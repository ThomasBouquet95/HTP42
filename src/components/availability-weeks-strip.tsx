import { MONTHS_PER_PAGE, WEEK_LABEL, groupByMonth, parseStoredWeeks, weekLabel, type WeekState } from "@/lib/availability-weeks";
import { mondayOf } from "@/lib/dates";

const CELL: Record<WeekState, string> = {
  A: "border-emerald-300 bg-emerald-50 text-emerald-900",
  P: "border-amber-300 bg-amber-50 text-amber-900",
  N: "border-rose-300 bg-rose-50 text-rose-900",
};

// Read-only view of the weeks a member confirmed on their home page, from this
// week on: one group per month, one square per week (the number is its
// Monday). The first six months only. Renders nothing when they have not answered.
export function AvailabilityWeeksStrip({ json, today }: { json: string; today: string }) {
  const snapshot = parseStoredWeeks(json).snapshot;
  const from = mondayOf(today);
  const weeks = Object.keys(snapshot)
    .filter((m) => m >= from)
    .sort()
    .map((monday) => ({ monday }));
  if (weeks.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1">
      {groupByMonth(weeks).slice(0, MONTHS_PER_PAGE).map((g) => (
        <span key={g.key} className="inline-flex items-center gap-1">
          <span className="text-[11px] font-medium text-slate-500">{g.label}</span>
          {g.weeks.map(({ monday }) => (
            <span
              key={monday}
              title={`Week of ${weekLabel(monday)}: ${WEEK_LABEL[snapshot[monday]]}`}
              className={`flex h-5 w-6 items-center justify-center rounded border text-[11px] font-semibold tabular-nums leading-none ${CELL[snapshot[monday]]}`}
            >
              {Number(monday.slice(8))}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}
