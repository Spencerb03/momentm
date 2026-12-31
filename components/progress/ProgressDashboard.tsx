"use client";
// Progress page: habit streaks and completion rates, a chart builder, and a
// workout summary, for the chosen period. All numbers come from lib/stats.ts.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Card from "@/components/Card";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { listHabits } from "@/lib/data/habits";
import { listEntriesBetween } from "@/lib/data/journal";
import { listWeighIns } from "@/lib/data/weights";
import { usePrefs } from "@/lib/prefsStore";
import { showWeight } from "@/lib/weight";
import { listLogsBetween } from "@/lib/data/logs";
import { listWorkouts } from "@/lib/data/workouts";
import { todayKey } from "@/lib/dates";
import { formatAmount } from "@/lib/progress";
import {
  habitStats,
  overallRate,
  workoutStats,
  type Period,
} from "@/lib/stats";
import { activityInfo, formatDuration, RATING_LABELS } from "@/lib/workouts";
import { mergeWorkoutLogs } from "@/lib/workoutCredit";
import JournalWeek from "./JournalWeek";
import ProgressChart from "./ProgressChart";
import NutritionCard from "./NutritionCard";
import WeightCard from "./WeightCard";
import type { ChartInput } from "@/lib/chartData";
import type { Habit, HabitLog, WeighIn, Workout } from "@/lib/types";

type Data = {
  habits: Habit[];
  logs: HabitLog[];
  workouts: Workout[];
  moods: ChartInput["moods"];
  weighIns: WeighIn[];
};

const pct = (r: number | null) =>
  r === null ? "–" : `${Math.round(r * 100)}%`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function ProgressDashboard() {
  // Keep the form in view even when nutrition charts finish loading later.
  const [weightFirst] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("weight")
  );
  const [period, setPeriod] = useState<Period>("7d");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  // Weight in the unit chosen in Settings → General.
  const weightUnit = usePrefs().weight_unit;

  useEffect(() => {
    const today = todayKey();
    Promise.all([
      listHabits(),
      listLogsBetween("2000-01-01", today),
      listWorkouts(),
      // Moods are only for the chart; a missing journal table just means none.
      listEntriesBetween("2000-01-01", today).catch(() => []),
      listWeighIns(),
    ])
      .then(([habits, logs, workouts, entries, weighIns]) =>
        setData({ habits, logs, workouts, moods: entries, weighIns }),
      )
      .catch((err: Error) => setError(err.message));
  }, []);

  // Habit totals include what workouts add (for habits that count workouts).
  const chartInput = useMemo<ChartInput | null>(
    () =>
      data && {
        habits: data.habits.filter((h) => !h.archived_at),
        logs: mergeWorkoutLogs(data.habits, data.logs, data.workouts),
        workouts: data.workouts,
        moods: data.moods,
        weights: data.weighIns.map((w) => ({
          weigh_date: w.weigh_date,
          weight: showWeight(w.weight_kg, weightUnit),
        })),
        weightUnit,
      },
    [data, weightUnit],
  );

  if (error)
    return (
      <p className="form-message" role="alert">
        {error}
      </p>
    );
  if (!data || !chartInput) return <p className="muted">Loading progress…</p>;

  const today = todayKey();
  const active = data.habits.filter((h) => !h.archived_at);
  const logs = chartInput.logs;
  const stats = active.map((h) => habitStats(h, logs, today, period));
  const w = workoutStats(data.workouts, today, period);
  const rate = overallRate(stats);
  const bestCurrent = stats.reduce<(typeof stats)[number] | null>(
    (top, s) => (!top || s.currentStreak > top.currentStreak ? s : top),
    null,
  );

  const weightCard = (
      <WeightCard
        weighIns={data.weighIns}
        unit={weightUnit}
        onChange={(weighIns) => setData((d) => d && { ...d, weighIns })}
      />
  );

  return (
    <div className="stack">
      {weightFirst && weightCard}
      <SegmentedControl<Period>
        name="period"
        label="Period"
        value={period}
        onChange={setPeriod}
        options={[
          { value: "7d", label: "Last 7 days" },
          { value: "30d", label: "Last 30 days" },
          { value: "all", label: "All time" },
        ]}
      />

      <div className="stat-grid">
        <div className="stat-tile">
          <span className="stat-label">Habit completion</span>
          <span className="stat-value">{pct(rate)}</span>
          {rate === null && (
            <span className="muted small">
              {stats.length === 0
                ? "No active habits"
                : "Nothing to count yet: a day or week counts once it's met or over"}
            </span>
          )}
        </div>
        <div className="stat-tile">
          <span className="stat-label">Top current streak</span>
          <span className="stat-value">
            {bestCurrent && bestCurrent.currentStreak > 0
              ? bestCurrent.currentStreak
              : "–"}
          </span>
          <span className="muted small">
            {bestCurrent && bestCurrent.currentStreak > 0
              ? `${bestCurrent.habit.name} (${bestCurrent.unit}s)`
              : "Meet a habit's goal to start a streak"}
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Workouts</span>
          <span className="stat-value">{w.count}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Active time</span>
          <span className="stat-value">
            {w.minutes ? formatDuration(w.minutes) : "–"}
          </span>
        </div>
      </div>

      <ProgressChart input={chartInput} period={period} />

      <NutritionCard period={period} />

      {!weightFirst && weightCard}

      <section>
        <h2 className="group-title">Habits</h2>
        {stats.length === 0 ? (
          <Card>
            <p>
              No active habits yet.{" "}
              <Link href="/habits" className="link-button">
                Create a habit
              </Link>
            </p>
          </Card>
        ) : (
          <ul className="log-list">
            {stats.map((s) => (
              <li key={s.habit.id} className="log-row">
                <div className="log-main">
                  <div className="log-info">
                    <span className="habit-name">{s.habit.name}</span>
                    <span className="muted small">
                      {s.possible
                        ? `${s.completed} of ${plural(s.possible, s.unit)} met`
                        : s.unit === "day"
                          ? "Nothing to count yet: today counts once it's met"
                          : "Nothing to count yet: this week counts once it's met or over"}
                      {s.habit.tracking_type === "numeric" &&
                        ` · ${formatAmount(s.total)}${s.habit.unit ? ` ${s.habit.unit}` : ""} logged`}
                    </span>
                  </div>
                  <span className="stat-rate">{pct(s.rate)}</span>
                </div>
                <div className="progress-bar" aria-hidden="true">
                  <span
                    style={{ width: `${Math.round((s.rate ?? 0) * 100)}%` }}
                  />
                </div>
                <span className="muted small">
                  Current streak:{" "}
                  <strong>{plural(s.currentStreak, s.unit)}</strong> · Best:{" "}
                  <strong>{plural(s.bestStreak, s.unit)}</strong>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="group-title">Workouts</h2>
        {w.count === 0 ? (
          <Card>
            <p>No workouts in this period.</p>
          </Card>
        ) : (
          <Card>
            <ul className="summary-list">
              {w.byActivity.map((a) => (
                <li key={a.activity}>
                  <strong>{activityInfo(a.activity).label}</strong>
                  <span className="muted">
                    {plural(a.count, "workout")} · {formatDuration(a.minutes)}
                    {Object.entries(a.distances).map(
                      ([unit, d]) => ` · ${formatAmount(d)} ${unit}`,
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {(w.avgDifficulty !== null || w.avgEnjoyment !== null) && (
              <p className="muted small summary-averages">
                {w.avgDifficulty !== null &&
                  `Avg difficulty: ${w.avgDifficulty.toFixed(1)} (${RATING_LABELS.difficulty[Math.round(w.avgDifficulty) - 1]})`}
                {w.avgDifficulty !== null && w.avgEnjoyment !== null && " · "}
                {w.avgEnjoyment !== null &&
                  `Avg enjoyment: ${w.avgEnjoyment.toFixed(1)} (${RATING_LABELS.enjoyment[Math.round(w.avgEnjoyment) - 1]})`}
              </p>
            )}
          </Card>
        )}
      </section>

      <JournalWeek />
    </div>
  );
}
