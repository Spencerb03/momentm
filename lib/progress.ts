// Turns a habit + its logged values into a progress status.
// Kept separate from the UI so the Progress section can reuse it later.

import { habitOn } from "./habits";
import type { Habit } from "./types";

export type ProgressStatus =
  | "done" //          minimum goal reached
  | "in_progress" //   minimum goal, partly there
  | "not_started" //   nothing logged yet
  | "within_limit" //  maximum goal, at or under the limit
  | "over_limit"; //   maximum goal, over the limit

export type HabitProgress = {
  current: number; // today's value (daily) or this week's total (weekly)
  target: number;
  status: ProgressStatus;
  /** 0–1, for a progress bar (minimum goals) or limit usage (maximum goals). */
  fraction: number;
};

/**
 * @param dayValue  the value logged on the selected day (null = nothing logged)
 * @param weekTotal the sum of values logged in the selected day's week
 * @param date      the day being judged: uses the goal the habit had then
 *                  (see goal history in lib/habits.ts); omitted = current goal
 */
export function habitProgress(
  rawHabit: Habit,
  dayValue: number | null,
  weekTotal: number,
  date?: string,
): HabitProgress {
  const habit = date ? habitOn(rawHabit, date) : rawHabit;
  const current = habit.frequency === "weekly" ? weekTotal : (dayValue ?? 0);
  const target = habit.target;
  const logged = habit.frequency === "weekly" ? weekTotal > 0 || dayValue !== null : dayValue !== null;

  if (habit.goal_direction === "at_most") {
    const fraction = target > 0 ? Math.min(current / target, 1) : current > 0 ? 1 : 0;
    if (!logged) return { current, target, status: "not_started", fraction: 0 };
    return { current, target, status: current <= target ? "within_limit" : "over_limit", fraction };
  }

  const fraction = target > 0 ? Math.min(current / target, 1) : 0;
  const status: ProgressStatus =
    current >= target ? "done" : current > 0 ? "in_progress" : "not_started";
  return { current, target, status, fraction };
}

export function formatAmount(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}
