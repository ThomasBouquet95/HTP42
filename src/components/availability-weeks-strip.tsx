import { WEEK_LABEL, parseStoredWeeks, weekLabel, type WeekState } from "@/lib/availability-weeks";
import { mondayOf } from "@/lib/dates";

const CELL: Record<WeekState, string> = {
  A: "border-emerald-300 bg-emerald-50 text-emerald-900",
  P: "border-amber-300 bg-amber-50 text-amber-900",
  N: "border-rose-300 bg-rose-50 text-rose-900",
};

// Read-only view of the weeks a member confirmed on their home page, from this
// week on. Renders nothing when they have not answered.
export function AvailabilityWeeksStrip({ json, today }: { json: string; today: string }) {
  const snapshot = parseStoredWeeks(json).snapshot;
  const from = mondayOf(today);
  const weeks = Object.keys(snapshot).filter((m) => m >= from).sort();
  if (weeks.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {weeks.map((m) => (
        <span
          key={m}
          title={`Week of ${weekLabel(m)}: ${WEEK_LABEL[snapshot[m]]}`}
          className={`rounded border px-1.5 py-0.5 text-center text-[11px] leading-tight ${CELL[snapshot[m]]}`}
        >
          <span className="block opacity-70">{weekLabel(m)}</span>
          <span className="block font-semibold">{WEEK_LABEL[snapshot[m]]}</span>
        </span>
      ))}
    </div>
  );
}
