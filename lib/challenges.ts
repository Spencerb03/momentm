// Challenge presets and rules (pure functions: no database, no UI).
//
// Rules:
// - Day 1 is the start date; a challenge lasts length_days days.
// - A requirement is met on a day when:
//     linked to a habit → that habit's goal was met that day (from habit_logs)
//     not linked        → it was checked off that day (challenge_checks)
// - A day is complete when every requirement is met, or (flexible mode) it's
//   a cheat day. A day is "missed" once it's over (before today) and incomplete.
// - Hardcore: any missed day fails the challenge (the user restarts at Day 1).
// - Flexible: missed days are only counted.
// - Paused days don't count at all: the day counter freezes and the end date
//   moves later. An ongoing pause covers its start date through today.
// - An exempted (excused) requirement counts as met on that day.
// Status changes are never written automatically; the UI asks the user.

import { addDays, parseDateKey, todayKey } from "./dates";
import { habitProgress } from "./progress";
import { combinedValue, type Credit } from "./workoutCredit";
import type {
  Challenge,
  ChallengeCheatDay,
  ChallengeCheck,
  ChallengeMode,
  ChallengeRequirement,
  Habit,
  HabitLog,
  Workout,
} from "./types";

/** `targets` suggests a goal by the linked habit's unit (lowercase), e.g. { oz: 128 }. */
export type PresetRequirement = { label: string; category?: string; targets?: Record<string, number> };

const GALLON = { ounce: 128, ounces: 128, "fl. oz.": 128, gal: 1, litre: 3.8, litres: 3.8, milliliter: 3785, milliliters: 3785, oz: 128, "fl oz": 128, cups: 16, cup: 16, ml: 3785, l: 3.8, liters: 3.8, liter: 3.8, gallon: 1, gallons: 1 };
const THREE_LITERS = { oz: 101, "fl oz": 101, cups: 13, cup: 13, ml: 3000, l: 3, liters: 3, liter: 3 };
const PAGES_10 = { pages: 10, page: 10 };
const minutes = (n: number) => ({ minutes: n, minute: n, min: n, mins: n });
export type Preset = {
  key: string;
  name: string;
  description: string;
  length_days: number;
  mode: ChallengeMode;
  cheat_days_allowed: number;
  requirements: PresetRequirement[];
};

// Inspired by the popular 75-day challenge programs; fully editable.
export const PRESETS: Preset[] = [
  {
    key: "hard",
    name: "75 Hard-style",
    description: "Strict: two workouts a day, no cheat days. Hardcore mode.",
    length_days: 75,
    mode: "hardcore",
    cheat_days_allowed: 0,
    requirements: [
      { label: "Two 45-minute workouts (one outdoors)", category: "exercise", targets: minutes(90) },
      { label: "Follow your diet (no cheat meals)", category: "nutrition" },
      { label: "No alcohol" },
      { label: "Drink 1 gallon of water", category: "hydration", targets: GALLON },
      { label: "Read 10 pages of nonfiction", category: "reading", targets: PAGES_10 },
      { label: "Take a progress photo" },
    ],
  },
  {
    key: "medium",
    name: "75 Medium-style",
    description: "One workout a day and healthy basics. Flexible, a few cheat days.",
    length_days: 75,
    mode: "flexible",
    cheat_days_allowed: 5,
    requirements: [
      { label: "One 45-minute workout", category: "exercise", targets: minutes(45) },
      { label: "Eat healthy", category: "nutrition" },
      { label: "Drink 3 liters of water", category: "hydration", targets: THREE_LITERS },
      { label: "Read 10 pages", category: "reading", targets: PAGES_10 },
    ],
  },
  {
    key: "soft",
    name: "75 Soft-style",
    description: "Gentle start: daily movement, water, reading. Flexible, more cheat days.",
    length_days: 75,
    mode: "flexible",
    cheat_days_allowed: 10,
    requirements: [
      { label: "45 minutes of activity", category: "exercise", targets: minutes(45) },
      { label: "Drink 3 liters of water", category: "hydration", targets: THREE_LITERS },
      { label: "Read 10 pages", category: "reading", targets: PAGES_10 },
    ],
  },
  {
    key: "custom",
    name: "Custom",
    description: "Start from scratch and add your own requirements.",
    length_days: 30,
    mode: "flexible",
    cheat_days_allowed: 3,
    requirements: [],
  },
];

/** Suggest a daily habit to link to a preset requirement (same category). */
export function suggestHabit(req: PresetRequirement, habits: Habit[]): string | null {
  if (!req.category) return null;
  const match = habits.find(
    (h) => !h.archived_at && h.frequency === "daily" && h.category === req.category,
  );
  return match?.id ?? null;
}

/** Suggested challenge goal for a linked amount habit, or null for checkbox habits. */
export function suggestTarget(req: PresetRequirement | undefined, habit: Habit | undefined): number | null {
  if (!habit || habit.tracking_type !== "numeric") return null;
  const unit = (habit.unit ?? "").trim().toLowerCase();
  return req?.targets?.[unit] ?? habit.target;
}

/** The linked habit with the challenge's goal applied (undefined if not linked). */
export function goalHabit(req: ChallengeRequirement, habits: Habit[]): Habit | undefined {
  const habit = req.habit_id ? habits.find((h) => h.id === req.habit_id) : undefined;
  if (!habit) return undefined;
  // The challenge's goal replaces the habit's on every challenge day.
  return req.target !== null && habit.tracking_type === "numeric"
    ? { ...habit, target: req.target, goal_history: [] }
    : habit;
}

/**
 * While a challenge is running, linked habits use the challenge's goal
 * (e.g. 128 oz instead of 100 oz). Returns the adjusted habits and the ids
 * that were changed.
 */
export function applyChallengeGoals(
  habits: Habit[],
  active: { challenge: Challenge; requirements: ChallengeRequirement[]; pauses?: PauseSpan[] } | null,
  date: string,
): { habits: Habit[]; overridden: Set<string> } {
  const overridden = new Set<string>();
  const pauses = active?.pauses ?? [];
  if (
    !active ||
    date < active.challenge.start_date ||
    date > endDate(active.challenge, pauses) ||
    isPausedOn(date, pauses)
  ) {
    return { habits, overridden };
  }
  const effective=active.requirements.map(r=>requirementOn(r,date));
  const result = habits.map((h) => {
    const req = effective.find((r) => r.habit_id === h.id && r.target !== null);
    if (!req || h.tracking_type !== "numeric" || h.frequency !== "daily") return h;
    overridden.add(h.id);
    return { ...h, target: req.target as number, goal_history: [] };
  });
  return { habits: result, overridden };
}

export type PauseSpan = { start_date: string; end_date: string | null };

/** True when `date` falls in a pause (an ongoing pause runs through today). */
export function isPausedOn(date: string, pauses: PauseSpan[], today: string = todayKey()): boolean {
  return pauses.some((p) => date >= p.start_date && (p.end_date ? date < p.end_date : date <= today));
}

/** Last day of the challenge, pushed later by paused days. */
export function endDate(
  c: Pick<Challenge, "start_date" | "length_days">,
  pauses: PauseSpan[] = [],
  today: string = todayKey(),
): string {
  if (pauses.length === 0) return addDays(c.start_date, c.length_days - 1);
  let count = 0;
  let d = c.start_date;
  for (let i = 0; i < 5000; i++, d = addDays(d, 1)) {
    if (!isPausedOn(d, pauses, today) && ++count === c.length_days) return d;
  }
  return d;
}

/** Day number of `date` (Day 1 = start date), not counting paused days. */
export function dayNumber(
  c: Pick<Challenge, "start_date">,
  date: string,
  pauses: PauseSpan[] = [],
  today: string = todayKey(),
): number {
  const ms = parseDateKey(date).getTime() - parseDateKey(c.start_date).getTime();
  const calendarDays = Math.round(ms / 86_400_000) + 1;
  if (pauses.length === 0 || date < c.start_date) return calendarDays;
  let paused = 0;
  for (let d = c.start_date; d <= date; d = addDays(d, 1)) if (isPausedOn(d, pauses, today)) paused++;
  // On a paused day, show the last counted day (the counter is frozen).
  return Math.max(calendarDays - paused, 1);
}

/** Total paused days so far. */
export function pausedDayCount(pauses: PauseSpan[], today: string = todayKey()): number {
  let n = 0;
  for (const p of pauses) {
    const last = p.end_date ? addDays(p.end_date, -1) : today;
    for (let d = p.start_date; d <= last; d = addDays(d, 1)) n++;
  }
  return n;
}

export function requirementOn(row:ChallengeRequirement,date:string):ChallengeRequirement{
  const saved=row.previous_rules?.find(h=>date<h.until);
  return saved?{...row,...saved,rule_version:0,previous_rules:undefined}:row;
}

export type ChallengeData = {
  challenge?:Challenge;
  requirements: ChallengeRequirement[];
  checks: ChallengeCheck[];
  cheatDays: ChallengeCheatDay[];
  habits: Habit[];
  workouts?: Workout[];
  logs: HabitLog[]; // hand-logged entries
  credit?: Credit; // what workouts add (see lib/workoutCredit.ts)
  pauses?: PauseSpan[];
  exemptions?: { requirement_id: string; exempt_date: string }[];
};

export function isExempt(req: ChallengeRequirement, date: string, d: ChallengeData): boolean {
  return (d.exemptions ?? []).some((e) => e.requirement_id === req.id && e.exempt_date === date);
}

// Only infer rules for unlinked, built-in workout labels. Preserve custom and manual checks.
export function workoutRequirement(req:ChallengeRequirement,date:string,d:ChallengeData){
  if(req.habit_id || !d.workouts) return null;
  const rule=req.workout_rule;
  if(rule){
    const weekly=rule.frequency==="weekly";
    const start=weekly?addDays(date,-((parseDateKey(date).getDay()+6)%7)):date;
    const limit=weekly?addDays(start,6):date;
    const end=d.challenge?endDate(d.challenge,d.pauses):limit;
    const first=d.challenge && d.challenge.start_date>start?d.challenge.start_date:start;
    const due=end<limit?end:limit;
    const valid=(day:string)=>day>=first && day<=due && !isPausedOn(day,d.pauses??[]);
    const days=Array.from({length:weekly?7:1},(_,i)=>addDays(start,i)).filter(valid);
    const sessions=d.workouts.filter(w=>valid(w.workout_date) && w.workout_date<=date && w.duration_minutes>=rule.minutes);
    const count=rule.distinctDays?new Set(sessions.map(w=>w.workout_date)).size:sessions.length;
    const target=Math.min(rule.days,Math.max(1,days.length));
    const pending=weekly && date<due && count<target;
    return {met:count>=target,pending,text:count+" / "+target+" workouts · "+rule.minutes+"+ min"+(pending?" · Week in progress":"")};
  }
  if(req.rule_version || req.previous_rules?.length) return null;
  const label=req.label.trim().toLowerCase();
  const hard=label==="two 45-minute workouts (one outdoors)";
  const minutes=label==="45 minutes of activity";
  const single=label.match(/^(?:(?:1|one|a) )?(\d+)\s*[- ]?\s*min(?:ute)?s?\s*(?:workout|exercise)(?: (?:per day|daily|a day))?$/);
  if(!hard && !minutes && !single) return null;
  const sessions=d.workouts.filter(w=>w.workout_date===date);
  if(minutes){
    const total=sessions.reduce((sum,w)=>sum+w.duration_minutes,0);
    return {met:total>=45,text:total+" / 45 minutes"};
  }
  const threshold=hard?45:Number(single?.[1]);
  const eligible=sessions.filter(w=>w.duration_minutes>=threshold);
  const outside=eligible.some(w=>w.setting==="outdoor");
  const target=hard?2:1;
  return {met:eligible.length>=target && (!hard || outside),
    text:Math.min(target,eligible.length)+" / "+target+" workouts of "+threshold+"+ min"+(hard?(outside?" · Outdoor done":" · Outdoor needed"):"")};
}

export function requirementMet(req: ChallengeRequirement, date: string, d: ChallengeData): boolean {
  req=requirementOn(req,date);
  if (isExempt(req, date, d)) return true;
  if (req.habit_id) {
    const habit = goalHabit(req, d.habits);
    if (habit) {
      const log = d.logs.find((l) => l.habit_id === habit.id && l.log_date === date);
      const value = combinedValue(log, d.credit?.(habit.id, date) ?? 0);
      const status = habitProgress(habit, value, 0, date).status;
      return status === "done" || status === "within_limit";
    }
  }
  const activity=workoutRequirement(req,date,d);
  if(req.workout_rule)return !!activity?.met || !!activity?.pending;
  return !!activity?.met || d.checks.some((c) => c.requirement_id === req.id && c.check_date === date);
}

export function isCheatDay(date: string, d: ChallengeData): boolean {
  return d.cheatDays.some((c) => c.day_date === date);
}

export function dayComplete(c: Challenge, date: string, d: ChallengeData): boolean {
  if (c.mode === "flexible" && isCheatDay(date, d)) return true;
  return d.requirements.length > 0 && d.requirements.every((r) => requirementMet(r, date, d));
}

export type ChallengeSummary = {
  today: number; // today's day number (may exceed length when finished)
  paused: boolean; // a pause is ongoing
  exemptionsUsed: number;
  pausedDays: number; // total paused days so far
  end: string;
  completedDays: number;
  missedDays: string[]; // past, incomplete days
  cheatDaysUsed: number;
  cheatDaysLeft: number;
  failed: boolean; // hardcore and a day was missed
  finished: boolean; // every day of the challenge is over
};

export function summarize(c: Challenge, d: ChallengeData, today: string): ChallengeSummary {
  const pauses = d.pauses ?? [];
  const paused = (day: string) => isPausedOn(day, pauses, today);
  const end = endDate(c, pauses, today);
  const lastPast = addDays(today, -1) < end ? addDays(today, -1) : end;
  let completed = 0;
  const missed: string[] = [];
  for (let day = c.start_date; day <= lastPast; day = addDays(day, 1)) {
    if (paused(day)) continue; // paused days don't count either way
    if (dayComplete(c, day, d)) completed++;
    else missed.push(day);
  }
  // Today counts as completed once it's complete (it can't be missed yet).
  if (today >= c.start_date && today <= end && !paused(today) && dayComplete(c, today, d)) completed++;

  const used = c.mode === "flexible" ? d.cheatDays.length : 0;
  return {
    today: dayNumber(c, today, pauses, today),
    paused: pauses.some((p) => p.end_date === null),
    exemptionsUsed: (d.exemptions ?? []).length,
    pausedDays: pausedDayCount(pauses, today),
    end,
    completedDays: completed,
    missedDays: missed,
    cheatDaysUsed: used,
    cheatDaysLeft: Math.max(0, c.cheat_days_allowed - used),
    failed: c.mode === "hardcore" && missed.length > 0,
    finished: today > end,
  };
}

export type ChallengeSettings = Pick<
  Challenge,
  "name" | "length_days" | "mode" | "cheat_days_allowed" | "start_date"
>;

/** Returns an error message, or null when the new challenge is valid. */
export function validateChallenge(
  c: ChallengeSettings,
  requirements: { label: string; target?: number | null }[],
): string | null {
  if (!c.name.trim()) return "Give the challenge a name.";
  if (c.name.trim().length > 80) return "Name must be 80 characters or fewer.";
  if (!Number.isInteger(c.length_days) || c.length_days < 1 || c.length_days > 365)
    return "Length must be a whole number of days from 1 to 365.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.start_date)) return "Choose a start date.";
  if (c.mode === "flexible") {
    if (!Number.isInteger(c.cheat_days_allowed) || c.cheat_days_allowed < 0)
      return "Cheat days must be a whole number of 0 or more.";
    if (c.cheat_days_allowed >= c.length_days) return "Cheat days must be fewer than the challenge length.";
  }
  if (requirements.length === 0) return "Add at least one daily requirement.";
  if (requirements.some((r) => !r.label.trim())) return "Every requirement needs a description.";
  if (requirements.some((r) => r.label.trim().length > 80))
    return "Requirements must be 80 characters or fewer.";
  if (requirements.some((r) => r.target !== undefined && r.target !== null && !(Number.isFinite(r.target) && r.target > 0)))
    return "Linked amount goals must be a number greater than 0.";
  return null;
}
