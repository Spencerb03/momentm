"use client";
// End-of-day review on Today: a small button (from 6 PM for today, any time
// for past days; highlighted until the day is finished) that opens a dropdown
// panel. Summarizes daily habits,
// lets "at most" habits be confirmed in one tap, and shows the challenge and
// scheduled workouts. "Finish day" just records that the day was reviewed;
// everything stays editable.

import { useEffect, useRef, useState } from "react";
import { useNutrition } from "@/components/NutritionProvider";
import Link from "next/link";
import {
  finishDay,
  getReview,
  reopenDay,
  reviewError,
} from "@/lib/data/reviews";
import { loadSchedule, type Schedule } from "@/lib/data/schedule";
import type { ActiveChallenge } from "@/lib/data/challenges";
import {
  dayNumber,
  endDate,
  isPausedOn,
  requirementMet,
} from "@/lib/challenges";
import { formatDayLabel, formatTimestamp, todayKey } from "@/lib/dates";
import { reviewHabits, reviewVisible } from "@/lib/review";
import { usePrefs } from "@/lib/prefsStore";
import { occurrencesOn } from "@/lib/schedule";
import { activityInfo } from "@/lib/workouts";
import type { Credit } from "@/lib/workoutCredit";
import type { DayReview, Habit, HabitLog, Workout } from "@/lib/types";

const STATUS_TEXT: Record<string, string> = {
  in_progress: "in progress",
  not_started: "not logged",
  over_limit: "over the limit",
};

export default function DayReviewCard({
  date,
  daily,
  allHabits,
  logs,
  credit,
  challenge,
  workouts,
  onLogZero,
}: {
  date: string;
  daily: Habit[]; // daily habits shown on Today (challenge goals applied)
  allHabits: Habit[];
  logs: HabitLog[];
  credit: Credit;
  challenge: ActiveChallenge | null;
  workouts: Workout[];
  onLogZero: (habitId: string) => Promise<void>;
}) {
  const nutrition = useNutrition();
  const showMotivation = usePrefs().show_motivation;
  const today = todayKey();
  const [review, setReview] = useState<DayReview | null>(null);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fromReminder]=useState(()=>typeof window!=="undefined"&&new URLSearchParams(window.location.search).has("review")&&date===today);
  const [open, setOpen] = useState(fromReminder);
  const box = useRef<HTMLDivElement>(null);

  // Close the dropdown on an outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node))
        setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const visible = fromReminder||reviewVisible(date, today, new Date().getHours());

  useEffect(() => {
    if (!visible) return;
    getReview(date)
      .then(setReview)
      .catch((err: Error) => setError(reviewError(err)))
      .finally(() => setLoaded(true));
    loadSchedule()
      .then(setSchedule)
      .catch(() => setSchedule({ plans: [], skips: [], restDays: [] }));
  }, [date, visible]);

  if (!visible || !loaded)
    return error ? <p className="muted small">{error}</p> : null;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(reviewError(err as Error));
    } finally {
      setBusy(false);
    }
  }

  const habits = reviewHabits(daily, logs, credit, date);
  const total = daily.length;

  // Challenge status for this day (if one is running and not paused).
  let challengeLine: { day: number; done: number; total: number } | null = null;
  if (challenge) {
    const c = challenge.challenge;
    const pauses = challenge.pauses;
    if (
      date >= c.start_date &&
      date <= endDate(c, pauses) &&
      !isPausedOn(date, pauses)
    ) {
      const data = { ...challenge, habits: allHabits, logs, credit };
      challengeLine = {
        day: dayNumber(c, date, pauses),
        done: challenge.requirements.filter((r) =>
          requirementMet(r, date, data),
        ).length,
        total: challenge.requirements.length,
      };
    }
  }

  const planned = schedule
    ? occurrencesOn(schedule.plans, schedule.skips, workouts, date, today)
    : [];
  const allDone =
    habits.unfinished.length === 0 &&
    habits.unconfirmedLimits.length === 0 &&
    (!challengeLine || challengeLine.done === challengeLine.total) &&
    planned.every((p) => p.status === "done");
  // No habits, challenge, or planned workouts: no highlight (nothing to review).
  const nothingToReview = total === 0 && !challengeLine && planned.length === 0 && !nutrition.count(date);

  return (
    <div className="review-dropdown" ref={box}>
      <button
        type="button"
        className={
          review || nothingToReview
            ? "btn review-trigger"
            : "btn btn-primary review-trigger nudge"
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
      >
        {review
          ? "Day reviewed ✓"
          : date === today
            ? "End-of-day review"
            : "Review this day"}
        <span aria-hidden="true" className="review-caret">
          ▾
        </span>
      </button>

      {open && (
        <div
          className="review-panel"
          role="dialog"
          aria-label="End-of-day review"
        >
          <div className="review-panel-header">
            <h2>
              {date === today
                ? "End-of-day review"
                : `Review: ${formatDayLabel(date)}`}
            </h2>
            <button
              type="button"
              className="btn btn-icon"
              aria-label="Close"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>

          <div className="review-section">
            <strong>Habits</strong>
            {total === 0 ? (
              <span className="muted small">No daily habits on this day.</span>
            ) : (
              <span className="small">
                {habits.met.length} of {total} daily habits met
              </span>
            )}
            {habits.unfinished.length > 0 && (
              <ul className="review-list">
                {habits.unfinished.map(({ habit, status }) => (
                  <li key={habit.id}>
                    <span>
                      {habit.name}{" "}
                      <span className="muted small">
                        · {STATUS_TEXT[status] ?? status}
                      </span>
                    </span>
                    <a
                      href={`#habit-${habit.id}`}
                      className="link-button small"
                      onClick={() => setOpen(false)}
                    >
                      Go to habit
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {habits.unconfirmedLimits.length > 0 && (
              <ul className="review-list">
                {habits.unconfirmedLimits.map((habit) => (
                  <li key={habit.id}>
                    <span>
                      {habit.name}{" "}
                      <span className="muted small">· nothing logged</span>
                    </span>
                    <button
                      type="button"
                      className="btn btn-small"
                      disabled={busy}
                      title="Logs 0 for this day"
                      onClick={() => run(() => onLogZero(habit.id))}
                    >
                      Stayed within limit
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="review-section">
            <strong>Nutrition</strong>
            <span className="small">
              {nutrition.status || `${nutrition.count(date)} of 4 meal categories logged. `}
              {!nutrition.status && (nutrition.qualifies(date) ? "Streak goal met." : "Log any two to count this day.")}
            </span>
            <Link className="link-button small" href={`/nutrition?date=${date}`}>View food log</Link>
          </div>

          {challengeLine && (
            <div className="review-section">
              <strong>Challenge</strong>
              <span className="small">
                Day {challengeLine.day}: {challengeLine.done} of{" "}
                {challengeLine.total} requirements done
                {challengeLine.done === challengeLine.total && " ✓"}
              </span>
              {challengeLine.done < challengeLine.total && (
                <Link href="/challenge" className="link-button small">
                  Open challenge
                </Link>
              )}
            </div>
          )}

          {planned.length > 0 && (
            <div className="review-section">
              <strong>Scheduled workouts</strong>
              <ul className="review-list">
                {planned.map(({ plan, status }) => (
                  <li key={plan.id}>
                    <span>
                      {activityInfo(plan.activity).label}
                      {plan.note && (
                        <span className="muted small"> · {plan.note}</span>
                      )}
                    </span>
                    <span
                      className={
                        status === "done"
                          ? "status-pill pill-done"
                          : "status-pill"
                      }
                    >
                      {status === "done" ? "Done" : "Not done"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {allDone && total > 0 && (
            <p className="small review-all-done">
              Everything&apos;s done.{showMotivation && " Nice work!"}
            </p>
          )}

          {error && (
            <p className="form-message" role="alert">
              {error}
            </p>
          )}

          <div className="card-actions">
            {review ? (
              <>
                <span className="muted small">
                  Reviewed {formatTimestamp(review.reviewed_at)} ✓
                </span>
                <button
                  type="button"
                  className="link-button small"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await reopenDay(date);
                      setReview(null);
                    })
                  }
                >
                  Reopen
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  run(async () => setReview(await finishDay(date)))
                }
              >
                Finish day
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
