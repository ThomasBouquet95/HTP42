// Week-by-week availability for the coming weeks. Client-safe and pure.
//
// Each week starts as a guess from the member's staffings (how many days a
// week their projects take). The member can change any week; only the weeks
// they changed are remembered as overrides, so the others keep following their
// projects as staffings change.

import { addWeeksIso, mondayOf, parseIsoDate, toIsoDate } from "./dates";

export type WeekState = "A" | "P" | "N"; // free, partly free, busy
export const WEEK_STATES: WeekState[] = ["A", "P", "N"];
export const WEEK_LABEL: Record<WeekState, string> = { A: "Free", P: "Partly", N: "Busy" };

// How far ahead members plan, counted in months from the current week's, and how
// many of those months fit on one page of the home card.
export const MONTHS_AHEAD = 12;
export const MONTHS_PER_PAGE = 6;
// How many of the coming weeks decide the one-word status shown to the team.
const STATUS_WEEKS = 4;
// Days a week on projects from which a week counts as partly taken, or full.
const PARTLY_FROM = 0.5;
const BUSY_FROM = 4;
// A staffing without dates or allocated days: assume half the week.
const UNKNOWN_LOAD = 2.5;

export type WeekStaffing = {
  startDate: string | null;
  endDate: string | null;
  daysAllocated: number | null;
  status: string;
};

const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7));

// The Mondays from this week to the end of the last month ahead. Whole months,
// so a page of the home card never cuts one in two.
export function upcomingMondays(today: string, months = MONTHS_AHEAD): string[] {
  const out: string[] = [];
  const first = mondayOf(today);
  for (let m = first; monthIndex(m) < monthIndex(first) + months; m = addWeeksIso(m, 1)) out.push(m);
  return out;
}

const addDays = (iso: string, days: number) => {
  const d = parseIsoDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIsoDate(d);
};

// Monday-to-Friday days between two dates, both included.
function workingDays(from: string, to: string): number {
  if (to < from) return 0;
  const start = parseIsoDate(from).getTime();
  const total = Math.round((parseIsoDate(to).getTime() - start) / 86_400_000) + 1;
  const firstDow = (parseIsoDate(from).getUTCDay() + 6) % 7; // Monday = 0
  let n = Math.floor(total / 7) * 5;
  for (let i = 0; i < total % 7; i++) if ((firstDow + i) % 7 < 5) n++;
  return n;
}

// Days a week one staffing takes while it runs.
function weeklyLoad(s: WeekStaffing): number {
  if (!s.daysAllocated || s.daysAllocated <= 0 || !s.startDate || !s.endDate) return UNKNOWN_LOAD;
  const weeks = Math.max(1, workingDays(s.startDate, s.endDate) / 5);
  return Math.min(5, s.daysAllocated / weeks);
}

// The guess for each week from the member's staffings.
export function autoWeeks(mondays: string[], staffings: WeekStaffing[]): Record<string, WeekState> {
  const active = staffings.filter((s) => s.status !== "Completed");
  const out: Record<string, WeekState> = {};
  for (const monday of mondays) {
    const friday = addDays(monday, 4);
    let load = 0;
    for (const s of active) {
      if (s.startDate && s.startDate > friday) continue;
      if (s.endDate && s.endDate < monday) continue;
      load += weeklyLoad(s);
    }
    out[monday] = load >= BUSY_FROM ? "N" : load >= PARTLY_FROM ? "P" : "A";
  }
  return out;
}

export type StoredWeeks = {
  // Weeks the member set differently from the guess.
  overrides: Record<string, WeekState>;
  // Every week as the member last confirmed it, for the team to read.
  snapshot: Record<string, WeekState>;
};

const isState = (v: unknown): v is WeekState => v === "A" || v === "P" || v === "N";
const isMonday = (k: string) => /^\d{4}-\d{2}-\d{2}$/.test(k);

function cleanMap(v: unknown): Record<string, WeekState> {
  const out: Record<string, WeekState> = {};
  if (v && typeof v === "object") {
    for (const [k, s] of Object.entries(v as Record<string, unknown>)) if (isMonday(k) && isState(s)) out[k] = s;
  }
  return out;
}

export function parseStoredWeeks(json: string): StoredWeeks {
  try {
    const data = JSON.parse(json || "{}") as { o?: unknown; s?: unknown };
    return { overrides: cleanMap(data.o), snapshot: cleanMap(data.s) };
  } catch {
    return { overrides: {}, snapshot: {} };
  }
}

// What to store after the member saved `chosen` for the coming weeks.
export function buildStoredWeeks(
  mondays: string[],
  chosen: Record<string, WeekState>,
  auto: Record<string, WeekState>,
): { json: string; effective: Record<string, WeekState> } {
  const overrides: Record<string, WeekState> = {};
  const effective: Record<string, WeekState> = {};
  for (const m of mondays) {
    const value = isState(chosen[m]) ? chosen[m] : auto[m] ?? "A";
    effective[m] = value;
    if (value !== (auto[m] ?? "A")) overrides[m] = value;
  }
  return { json: JSON.stringify({ o: overrides, s: effective }), effective };
}

// Each coming week: the guess, and the value in force (override or guess).
export function effectiveWeeks(
  mondays: string[],
  auto: Record<string, WeekState>,
  overrides: Record<string, WeekState>,
): { monday: string; auto: WeekState; value: WeekState }[] {
  return mondays.map((monday) => {
    const guess = auto[monday] ?? "A";
    return { monday, auto: guess, value: overrides[monday] ?? guess };
  });
}

// The one-word status for the team, from the next few weeks.
export function overallStatus(values: WeekState[]): "Available" | "Partial" | "Not available" {
  const next = values.slice(0, STATUS_WEEKS);
  if (next.length > 0 && next.every((v) => v === "A")) return "Available";
  if (next.length > 0 && next.every((v) => v === "N")) return "Not available";
  return "Partial";
}

// Weeks grouped under the month their Monday falls in, in order.
export function groupByMonth<T extends { monday: string }>(weeks: T[]): { key: string; label: string; year: string; weeks: T[] }[] {
  const out: { key: string; label: string; year: string; weeks: T[] }[] = [];
  for (const w of weeks) {
    const key = w.monday.slice(0, 7);
    let group = out[out.length - 1];
    if (!group || group.key !== key) {
      group = { key, label: parseIsoDate(w.monday).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }), year: key.slice(0, 4), weeks: [] };
      out.push(group);
    }
    group.weeks.push(w);
  }
  return out;
}

// "5 Jan" for the Monday that starts a week.
export function weekLabel(monday: string): string {
  const d = parseIsoDate(monday);
  return `${d.getUTCDate()} ${d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}`;
}
