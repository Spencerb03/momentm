// End-of-day review rules (pure functions).
// - Shown for today from 6 PM; past days can be reviewed any time.
// - Summarizes daily habits: met, unfinished, and "at most" habits with no
//   entry (one tap confirms "stayed within limit" by logging 0).

import { habitOn } from "./habits";
import { habitProgress, type ProgressStatus } from "./progress";
import { combinedValue, type Credit } from "./workoutCredit";
import type { Habit, HabitLog } from "./types";

export const REVIEW_HOUR = 18; // 6 PM

/** Whether the review card appears for `date` at the given hour. */
export function reviewVisible(date: string, today: string, hour: number): boolean {
  return date < today || (date === today && hour >= REVIEW_HOUR);
}

export type HabitReview = {
  met: Habit[];
  unfinished: { habit: Habit; status: ProgressStatus }[];
  unconfirmedLimits: Habit[]; // "at most" habits with nothing logged
};

/** Daily habits for `date`, sorted into met / unfinished / limits to confirm. */
export function reviewHabits(daily: Habit[], logs: HabitLog[], credit: Credit, date: string): HabitReview {
  const out: HabitReview = { met: [], unfinished: [], unconfirmedLimits: [] };
  for (const habit of daily) {
    const log = logs.find((l) => l.habit_id === habit.id && l.log_date === date);
    const value = combinedValue(log, credit(habit.id, date));
    const status = habitProgress(habit, value, 0, date).status;
    if (status === "done" || status === "within_limit") out.met.push(habit);
    else if (habitOn(habit, date).goal_direction === "at_most" && value === null) out.unconfirmedLimits.push(habit);
    else out.unfinished.push({ habit, status });
  }
  return out;
}
