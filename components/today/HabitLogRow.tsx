"use client";
// One habit on the Today page: shows progress and lets the user log it.
// - Checkbox habits: one tap marks the day done / not done.
// - Amount habits: "Add" adds to the day's total; "Set" replaces the total.

import { useEffect, useState } from "react";
import { usePrefs } from "@/lib/prefsStore";
import { categoryLabel } from "@/lib/habits";
import { formatTimestamp, toDateKey } from "@/lib/dates";
import { formatAmount, habitProgress, type ProgressStatus } from "@/lib/progress";
import { combinedValue } from "@/lib/workoutCredit";
import type { Habit, HabitLog } from "@/lib/types";

const STATUS_TEXT: Record<ProgressStatus, string> = {
  done: "Goal met",
  in_progress: "In progress",
  not_started: "Not logged",
  within_limit: "Within limit",
  over_limit: "Over limit",
};

export default function HabitLogRow({
  habit,
  log,
  weekTotal,
  onChange,
  title,
  challengeGoal = false,
  fromWorkouts = 0,
  footer,
  anchorId,
}: {
  /** id on the row so other parts of the page can link to it (#habit-…). */
  anchorId?: string;
  /** Extra controls under the row (e.g. a challenge's "Excuse for this day"). */
  footer?: React.ReactNode;
  /** Amount logged workouts add on this day (calculated, not stored in the log). */
  fromWorkouts?: number;
  /** True when a running challenge has replaced this habit's goal. */
  challengeGoal?: boolean;
  /** Shown instead of the habit's name (used by challenge checklists). */
  title?: string;
  habit: Habit;
  log: HabitLog | undefined;
  weekTotal: number;
  /** New value for the selected day, or null to remove the day's entry. */
  onChange: (value: number | null) => Promise<void>;
}) {
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Day value = what was logged by hand + what workouts add.
  const dayValue = combinedValue(log, fromWorkouts);
  const manual = log ? log.value : 0;
  const progress = habitProgress(habit, dayValue, weekTotal);
  const isCheckbox = habit.tracking_type === "checkbox";
  const isWeekly = habit.frequency === "weekly";

  // A quick "pop" when the goal is reached (Settings → General).
  const showAnimations = usePrefs().show_animations;
  const met = progress.status === "done" || progress.status === "within_limit";
  const [wasMet, setWasMet] = useState(met);
  const [pop, setPop] = useState(false);
  if (met !== wasMet) {
    setWasMet(met);
    if (met && showAnimations) setPop(true);
  }
  useEffect(() => {
    if (!pop) return;
    const t = setTimeout(() => setPop(false), 900);
    return () => clearTimeout(t);
  }, [pop]);
  const unit = habit.unit ? ` ${habit.unit}` : "";

  // Show when an entry was changed on a later day than the day it belongs to.
  const editedLater = log && toDateKey(new Date(log.updated_at)) !== log.log_date;

  async function save(value: number | null) {
    setError("");
    setBusy(true);
    try {
      await onChange(value);
      setAmount("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  // Hint like "e.g. 25 oz": about a quarter of the target, as a round-ish number.
  const exampleAmount =
    habit.target >= 4 ? Math.round(habit.target / 4) : habit.target > 0 ? Math.round(habit.target * 50) / 100 : 1;
  const placeholder = `e.g. ${formatAmount(exampleAmount)}${unit}`;

  const typed = Number(amount);
  const amountValid = amount.trim() !== "" && Number.isFinite(typed) && typed >= 0;

  const checked = isCheckbox && dayValue !== null && dayValue > 0;

  return (
    <li id={anchorId} className={`log-row status-${progress.status}${pop ? " just-completed" : ""}`}>
      <div className="log-main">
        {isCheckbox && (
          <button
            type="button"
            className={checked ? "check-button checked" : "check-button"}
            aria-pressed={checked}
            aria-label={checked ? `Mark ${habit.name} not done` : `Mark ${habit.name} done`}
            disabled={busy || fromWorkouts > 0}
            title={fromWorkouts > 0 ? "Completed by a logged workout" : undefined}
            onClick={() => save(checked ? null : 1)}
          >
            {checked ? "✓" : ""}
          </button>
        )}

        <div className="log-info">
          <span className="habit-name">{title ?? habit.name}</span>
          <span className="muted small">
            {title ? `Habit: ${habit.name}` : categoryLabel(habit.category)}
            {" · "}
            {isCheckbox && !isWeekly
              ? checked
                ? fromWorkouts > 0
                  ? "Done by workout"
                  : "Done"
                : "Not done"
              : `${formatAmount(progress.current)} / ${formatAmount(progress.target)}${
                  isCheckbox ? "" : unit
                }${isWeekly ? " this week" : ""}${challengeGoal ? " · challenge goal" : ""}${
                  fromWorkouts > 0 && !isCheckbox ? ` · ${formatAmount(fromWorkouts)}${unit} from workouts` : ""
                }`}
          </span>
        </div>

        {!(isCheckbox && !isWeekly) && (
          <span className={`status-pill pill-${progress.status}`}>{STATUS_TEXT[progress.status]}</span>
        )}
      </div>

      {!(isCheckbox && !isWeekly) && (
        <div className="progress-bar" aria-hidden="true">
          <span style={{ width: `${Math.round(progress.fraction * 100)}%` }} />
        </div>
      )}

      {!isCheckbox && (
        <form
          className="log-amount"
          onSubmit={(e) => {
            e.preventDefault();
            if (amountValid) save(manual + typed);
          }}
        >
          <input
            className="input"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            placeholder={placeholder}
            aria-label={`Amount for ${habit.name}`}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-small" disabled={busy || !amountValid}>
            Add
          </button>
          <button
            type="button"
            className="btn btn-small"
            disabled={busy || !amountValid}
            onClick={() => save(Math.max(0, typed - fromWorkouts))}
            title="Replace the day's total with this amount"
          >
            Set total
          </button>
          {log && (
            <button
              type="button"
              className="btn btn-small"
              disabled={busy}
              onClick={() => save(null)}
              title={
                fromWorkouts > 0
                  ? "Remove what you logged by hand (workouts still count)"
                  : "Remove this day's entry (back to “Not logged”)"
              }
            >
              Clear
            </button>
          )}
          {isWeekly && dayValue !== null && (
            <span className="muted small">
              Logged this day: {formatAmount(dayValue)}
              {unit}
            </span>
          )}
        </form>
      )}

      {footer && <div className="log-footnote">{footer}</div>}

      {(editedLater || error) && (
        <p className="log-footnote small">
          {error ? (
            <span className="error-text">{error}</span>
          ) : (
            <span className="muted">Edited {formatTimestamp(log!.updated_at)}</span>
          )}
        </p>
      )}
    </li>
  );
}
