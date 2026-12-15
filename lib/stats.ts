// Progress statistics, computed from habits, habit logs, and workouts.
// Pure functions (no database, no UI) so they're easy to test and reuse.
//
// Rules:
// - A day (or week, for weekly habits) is "met" when the goal is reached:
//   minimum goals at/above target; maximum goals need an entry within the limit.
// - Today (this week) only counts once it's met, so an unfinished day
//   doesn't lower the completion rate or break a streak.
// - Days before a habit was created don't count.

import { addDays, toDateKey, weekRange } from "./dates";
import { habitProgress } from "./progress";
import type { Activity, Habit, HabitLog, Workout } from "./types";

export type Period = "7d" | "30d" | "all";

/** First day of the period (inclusive), or null for all time. */
export function periodStart(period: Period, today: string): string | null {
  if (period === "7d") return addDays(today, -6);
  if (period === "30d") return addDays(today, -29);
  return null;
}

export type HabitStats = {
  habit: Habit;
  unit: "day" | "week";
  currentStreak: number;
  bestStreak: number;
  completed: number; // days/weeks met in the period
  possible: number; //  days/weeks that counted in the period
  rate: number | null; // completed / possible, null if nothing counted yet
  total: number; //     sum of logged values in the period (amount habits)
};

const isMet = (status: string) => status === "done" || status === "within_limit";

export function habitStats(
  habit: Habit,
  logs: HabitLog[],
  today: string,
  period: Period,
): HabitStats {
  const mine = logs.filter((l) => l.habit_id === habit.id);
  const byDate = new Map(mine.map((l) => [l.log_date, l.value]));
  const created = toDateKey(new Date(habit.created_at));
  const pStart = periodStart(period, today);
  const inPeriod = (key: string) => pStart === null || key >= pStart;

  // Build the list of units (days or weeks) from creation until now, each
  // marked met / not met, and whether it's the current, unfinished one.
  const units: { key: string; met: boolean; current: boolean }[] = [];
  if (habit.frequency === "daily") {
    for (let d = created; d <= today; d = addDays(d, 1)) {
      const value = byDate.get(d);
      const met = isMet(habitProgress(habit, value ?? null, 0, d).status);
      units.push({ key: d, met, current: d === today });
    }
  } else {
    const thisWeek = weekRange(today).start;
    for (let w = weekRange(created).start; w <= thisWeek; w = addDays(w, 7)) {
      const end = addDays(w, 6);
      const total = mine
        .filter((l) => l.log_date >= w && l.log_date <= end)
        .reduce((s, l) => s + l.value, 0);
      // A week uses the goal it had on its last day (today for this week).
      const met = isMet(habitProgress(habit, null, total, end < today ? end : today).status);
      // A week counts toward the period if any of its days fall in it.
      units.push({ key: end, met, current: w === thisWeek });
    }
  }

  // The current, unfinished unit only counts if it's already met.
  const counted = units.filter((u) => u.met || !u.current);

  // Streaks over all history.
  let best = 0;
  let run = 0;
  for (const u of counted) {
    run = u.met ? run + 1 : 0;
    best = Math.max(best, run);
  }
  let current = 0;
  for (let i = counted.length - 1; i >= 0 && counted[i].met; i--) current++;

  const periodUnits = counted.filter((u) => inPeriod(u.key));
  const completed = periodUnits.filter((u) => u.met).length;
  const total = mine.filter((l) => inPeriod(l.log_date)).reduce((s, l) => s + l.value, 0);

  return {
    habit,
    unit: habit.frequency === "daily" ? "day" : "week",
    currentStreak: current,
    bestStreak: best,
    completed,
    possible: periodUnits.length,
    rate: periodUnits.length ? completed / periodUnits.length : null,
    total,
  };
}

/** Overall completion across habits: total met / total counted. */
export function overallRate(stats: HabitStats[]): number | null {
  const possible = stats.reduce((s, h) => s + h.possible, 0);
  if (possible === 0) return null;
  return stats.reduce((s, h) => s + h.completed, 0) / possible;
}

export type ActivitySummary = {
  activity: Activity;
  count: number;
  minutes: number;
  distances: Record<string, number>; // unit → total, e.g. { mi: 6.2 }
};

export type WorkoutStats = {
  count: number;
  minutes: number;
  byActivity: ActivitySummary[];
  avgDifficulty: number | null;
  avgEnjoyment: number | null;
};

export function workoutStats(workouts: Workout[], today: string, period: Period): WorkoutStats {
  const pStart = periodStart(period, today);
  const list = workouts.filter((w) => (pStart === null || w.workout_date >= pStart) && w.workout_date <= today);

  const map = new Map<Activity, ActivitySummary>();
  for (const w of list) {
    const s = map.get(w.activity) ?? { activity: w.activity, count: 0, minutes: 0, distances: {} };
    s.count++;
    s.minutes += w.duration_minutes;
    if (w.distance !== null && w.distance_unit) {
      s.distances[w.distance_unit] = (s.distances[w.distance_unit] ?? 0) + w.distance;
    }
    map.set(w.activity, s);
  }

  const avg = (values: (number | null)[]) => {
    const v = values.filter((x): x is number => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };

  return {
    count: list.length,
    minutes: list.reduce((s, w) => s + w.duration_minutes, 0),
    byActivity: [...map.values()].sort((a, b) => b.count - a.count),
    avgDifficulty: avg(list.map((w) => w.difficulty)),
    avgEnjoyment: avg(list.map((w) => w.enjoyment)),
  };
}
