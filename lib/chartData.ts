// Progress chart builder: turns habits, logs, workouts, and journal moods into
// one series of points for a chosen measure (y) and grouping (x).
// Pure functions (no database, no UI) so they're easy to test.
//
// Rules:
// - The range follows the Progress period (last 7 / 30 days, or all time
//   from the first thing logged).
// - Habit amounts include what workouts add (pass merged logs).
// - Daily completion counts daily habits only, from the day each was created.
// - Group by week: amounts and workouts are totals; completion and mood are
//   averages. Group by weekday: always the average per day.
// - Days with no value (no mood entry, before a habit existed) are skipped,
//   and an over-time chart starts at the first day that has a value.

import {
  addDays,
  parseDateKey,
  toDateKey,
  weekdayOrder,
  weekRange,
  weekSpanLabel,
} from "./dates";
import { MOODS } from "./journal";
import { formatAmount, habitProgress } from "./progress";
import { periodStart, type Period } from "./stats";
import { activityInfo, formatDuration } from "./workouts";
import type { Habit, HabitLog, Workout } from "./types";

export type MetricKey =
  | "completion"
  | "workout_minutes"
  | "workout_count"
  | "mood"
  | "weight"
  | `habit:${string}`;
export type GroupKey = "day" | "week" | "weekday" | "activity";

export type ChartInput = {
  habits: Habit[]; // active habits
  logs: HabitLog[]; // merged with workout credit
  workouts: Workout[];
  moods: { entry_date: string; mood: number | null }[];
  weights: { weigh_date: string; weight: number }[]; // already in weightUnit
  weightUnit: string;
};

export type ChartPoint = { key: string; label: string; value: number | null };

export type ChartResult = {
  title: string;
  points: ChartPoint[];
  max: number | null; // fixed top of the axis (100%, mood 5), or null = from the data
  format: (n: number) => string;
  note: string | null;
  // Line/area: connect across missing days, and let the axis start near the
  // lowest value instead of 0 (weight changes are small next to the total).
  connectGaps: boolean;
  zeroBased: boolean;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const isMet = (status: string) =>
  status === "done" || status === "within_limit";
const isWorkoutMetric = (m: MetricKey) =>
  m === "workout_minutes" || m === "workout_count";

export function metricOptions(
  habits: Habit[],
): { value: MetricKey; label: string; group: string }[] {
  return [
    { value: "completion", label: "Daily habit completion", group: "Overview" },
    { value: "workout_minutes", label: "Workout minutes", group: "Workouts" },
    { value: "workout_count", label: "Number of workouts", group: "Workouts" },
    { value: "mood", label: "Journal mood", group: "Journal" },
    { value: "weight", label: "Weight", group: "Body" },
    ...habits.map((h) => ({
      value: `habit:${h.id}` as MetricKey,
      label: h.name,
      group: "Habits",
    })),
  ];
}

export function groupOptions(
  metric: MetricKey,
): { value: GroupKey; label: string }[] {
  const base: { value: GroupKey; label: string }[] = [
    { value: "day", label: "Day" },
    { value: "week", label: "Week" },
    { value: "weekday", label: "Day of week" },
  ];
  return isWorkoutMetric(metric)
    ? [...base, { value: "activity", label: "Activity" }]
    : base;
}

/** First day of the chart: the period start, or the earliest data for all time. */
export function chartStart(
  period: Period,
  today: string,
  input: ChartInput,
): string {
  const p = periodStart(period, today);
  if (p) return p;
  const dates = [
    ...input.habits.map((h) => toDateKey(new Date(h.created_at))),
    ...input.workouts.map((w) => w.workout_date),
    ...input.moods.filter((m) => m.mood !== null).map((m) => m.entry_date),
    ...input.weights.map((w) => w.weigh_date),
  ].filter((d) => d <= today);
  return dates.length ? dates.reduce((a, b) => (a < b ? a : b)) : today;
}

const shortDate = (key: string) =>
  parseDateKey(key).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

function metricTitle(metric: MetricKey, habit: Habit | undefined): string {
  if (metric === "completion") return "Daily habit completion";
  if (metric === "workout_minutes") return "Workout minutes";
  if (metric === "workout_count") return "Workouts";
  if (metric === "mood") return "Journal mood";
  if (metric === "weight") return "Weight";
  return habit
    ? `${habit.name}${habit.tracking_type === "numeric" && habit.unit ? ` (${habit.unit})` : ""}`
    : "Habit";
}

export function buildChart(
  metric: MetricKey,
  group: GroupKey,
  period: Period,
  today: string,
  input: ChartInput,
): ChartResult {
  const habit = metric.startsWith("habit:")
    ? input.habits.find((h) => `habit:${h.id}` === metric)
    : undefined;
  if (group === "activity" && !isWorkoutMetric(metric)) group = "day";
  const start = chartStart(period, today, input);
  const days: string[] = [];
  for (let d = start; d <= today; d = addDays(d, 1)) days.push(d);

  // --- one value per day ---
  const daily = input.habits.filter((h) => h.frequency === "daily");
  const logValue = new Map(
    input.logs.map((l) => [`${l.habit_id}|${l.log_date}`, l.value]),
  );
  const moodBy = new Map(input.moods.map((m) => [m.entry_date, m.mood]));
  const weightBy = new Map(input.weights.map((w) => [w.weigh_date, w.weight]));
  const inRange = input.workouts.filter(
    (w) => w.workout_date >= start && w.workout_date <= today,
  );

  function dayValue(d: string): number | null {
    if (metric === "completion") {
      const existing = daily.filter(
        (h) => toDateKey(new Date(h.created_at)) <= d,
      );
      if (existing.length === 0) return null;
      const met = existing.filter((h) =>
        isMet(habitProgress(h, logValue.get(`${h.id}|${d}`) ?? null, 0, d).status),
      ).length;
      return met / existing.length;
    }
    if (metric === "workout_minutes")
      return inRange
        .filter((w) => w.workout_date === d)
        .reduce((s, w) => s + w.duration_minutes, 0);
    if (metric === "workout_count")
      return inRange.filter((w) => w.workout_date === d).length;
    if (metric === "mood") return moodBy.get(d) ?? null;
    if (metric === "weight") return weightBy.get(d) ?? null;
    if (!habit || toDateKey(new Date(habit.created_at)) > d) return null;
    return logValue.get(`${habit.id}|${d}`) ?? 0;
  }

  // Weekly totals for amounts/workouts; averages for rates and mood.
  const weekCombine: "sum" | "avg" =
    metric === "completion" || metric === "mood" || metric === "weight"
      ? "avg"
      : "sum";
  const combine = (values: (number | null)[], how: "sum" | "avg") => {
    const v = values.filter((x): x is number => x !== null);
    if (v.length === 0) return null;
    const sum = v.reduce((a, b) => a + b, 0);
    return how === "sum" ? sum : sum / v.length;
  };

  let points: ChartPoint[];
  let averaged = false;
  if (group === "activity") {
    const by = new Map<string, number>();
    for (const w of inRange)
      by.set(
        w.activity,
        (by.get(w.activity) ?? 0) +
          (metric === "workout_minutes" ? w.duration_minutes : 1),
      );
    points = [...by.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([a, v]) => ({
        key: a,
        label: activityInfo(a as Workout["activity"]).label,
        value: v,
      }));
  } else if (group === "week") {
    const weeks = new Map<string, (number | null)[]>();
    for (const d of days) {
      const w = weekRange(d).start;
      weeks.set(w, [...(weeks.get(w) ?? []), dayValue(d)]);
    }
    points = [...weeks.entries()].map(([w, vals]) => ({
      key: w,
      label: shortDate(w),
      value: combine(vals, weekCombine),
    }));
    averaged = weekCombine === "avg";
  } else if (group === "weekday") {
    const buckets: (number | null)[][] = WEEKDAYS.map(() => []);
    for (const d of days)
      buckets[(parseDateKey(d).getDay() + 6) % 7].push(dayValue(d));
    // Listed from the chosen week start (Mon… or Sun…).
    points = weekdayOrder().map((i) => ({
      key: WEEKDAYS[i],
      label: WEEKDAYS[i],
      value: combine(buckets[i], "avg"),
    }));
    averaged = true;
  } else {
    points = days.map((d) => ({
      key: d,
      label: shortDate(d),
      value: dayValue(d),
    }));
  }
  // Over time, start at the first day/week that has a value (e.g. when a
  // habit was created), instead of a run of empty columns.
  if (group === "day" || group === "week") {
    const first = points.findIndex((p) => p.value !== null);
    points = first === -1 ? [] : points.slice(first);
  }

  // --- formatting ---
  const checkbox = habit?.tracking_type === "checkbox";
  let format: (n: number) => string;
  let max: number | null = null;
  if (metric === "completion") {
    format = (n) => `${Math.round(n * 100)}%`;
    max = 1;
  } else if (metric === "mood") {
    format = (n) => (averaged ? n.toFixed(1) : `${n} · ${MOODS[n - 1] ?? ""}`);
    max = 5;
  } else if (metric === "weight") {
    format = (n) => `${Math.round(n * 10) / 10} ${input.weightUnit}`;
  } else if (metric === "workout_minutes") {
    format = (n) => formatDuration(Math.round(n));
  } else if (metric === "workout_count") {
    format = (n) => (averaged ? n.toFixed(1) : `${n}`);
  } else if (checkbox) {
    if (group === "day") {
      format = (n) => (n >= 1 ? "Done" : "Not done");
      max = 1;
    } else if (group === "weekday") {
      format = (n) => `${Math.round(n * 100)}% of days`;
      max = 1;
    } else {
      format = (n) => `${n} ${n === 1 ? "day" : "days"}`;
      max = 7;
    }
  } else {
    format = (n) =>
      `${formatAmount(Math.round(n * 10) / 10)}${habit?.unit ? ` ${habit.unit}` : ""}`;
  }

  let title = metricTitle(metric, habit);
  if (group === "week")
    title += weekCombine === "sum" ? " per week" : ", weekly average";
  else if (group === "weekday") title += ", average by day of week";
  else if (group === "activity") title += " by activity";
  else title += " per day";

  const notes: string[] = [];
  if (metric === "completion") notes.push("Daily habits only.");
  if (
    group === "week" &&
    days.length > 0 &&
    (weekRange(days[0]).start !== days[0] || weekRange(today).end !== today)
  )
    notes.push(
      `Weeks run ${weekSpanLabel().replace(" – ", "–")}; the first and last week may be partial.`,
    );
  if (metric === "mood") notes.push("Days without a mood are left out.");
  if (metric === "weight")
    notes.push(
      "Days without a weigh-in are skipped; the line connects the ones you logged.",
    );
  if (days.includes(today) && group === "day")
    notes.push("Today is still in progress.");

  return {
    title,
    points,
    max,
    format,
    note: notes.length ? notes.join(" ") : null,
    connectGaps: metric === "weight",
    zeroBased: metric !== "weight",
  };
}

/**
 * Round axis ticks from 0 up to at least `top` (about four steps), or, with
 * `bottom`, a tight range around the data (e.g. weight 178–184).
 */
export function niceTicks(top: number, bottom?: number): number[] {
  if (bottom !== undefined) {
    const span = Math.max(top - bottom, Math.abs(top) * 0.02, 1);
    const mag = 10 ** Math.floor(Math.log10(span / 4));
    const step = [1, 2, 2.5, 5, 10]
      .map((m) => m * mag)
      .find((s) => s >= span / 4)!;
    const lo = Math.floor(bottom / step) * step;
    const ticks: number[] = [];
    for (let t = lo; t < top + step * 0.999; t += step)
      ticks.push(Math.round(t * 1e6) / 1e6);
    return ticks.length > 1 ? ticks : [lo, lo + step];
  }
  if (top <= 0) return [0, 1];
  const rough = top / 4;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= rough)!;
  const ticks: number[] = [];
  for (let t = 0; t < top + step * 0.999; t += step)
    ticks.push(Math.round(t * 1e6) / 1e6);
  return ticks;
}

export type ChartType = "columns" | "line" | "area";

/** Chart types that fit a grouping: lines connect points in order, so not for activities. */
export function typeOptions(
  group: GroupKey,
): { value: ChartType; label: string }[] {
  const all: { value: ChartType; label: string }[] = [
    { value: "columns", label: "Columns" },
    { value: "line", label: "Line" },
    { value: "area", label: "Area" },
  ];
  return group === "activity" ? all.slice(0, 1) : all;
}

/**
 * Line segments for a series with gaps: consecutive points with values,
 * split wherever a value is missing (null). Returns index runs.
 */
export function lineRuns(values: (number | null)[]): number[][] {
  const runs: number[][] = [];
  let cur: number[] = [];
  values.forEach((v, i) => {
    if (v === null) {
      if (cur.length) runs.push(cur);
      cur = [];
    } else cur.push(i);
  });
  if (cur.length) runs.push(cur);
  return runs;
}
