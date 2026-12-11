"use client";
// A challenge's daily checklist for one day.
// - Unlinked requirements: a check button (saved in challenge_checks).
// - Linked requirements: the linked habit's own log row, so logging here also
//   logs the habit (and logging the habit on Today also completes this).
//   In `compact` mode (Today page, where the habit row is already shown)
//   linked items only show their status.

import { useState } from "react";
import HabitLogRow from "@/components/today/HabitLogRow";
import { goalHabit, requirementMet, type ChallengeData } from "@/lib/challenges";
import { formatAmount, habitProgress } from "@/lib/progress";
import { combinedValue } from "@/lib/workoutCredit";
import type { ChallengeRequirement } from "@/lib/types";

export default function ChallengeChecklist({
  date,
  data,
  compact = false,
  onCheck,
  onHabitChange,
}: {
  date: string;
  data: ChallengeData;
  compact?: boolean;
  onCheck: (requirementId: string, on: boolean) => Promise<void>;
  onHabitChange?: (habitId: string, value: number | null) => Promise<void>;
}) {
  return (
    <ul className="log-list">
      {data.requirements.map((req) => {
        // The linked habit, with the challenge's goal applied (e.g. 128 oz).
        const habit = goalHabit(req, data.habits);
        if (habit && !compact && onHabitChange) {
          return (
            <HabitLogRow
              key={`${req.id}-${date}`}
              title={req.label}
              habit={habit}
              log={data.logs.find((l) => l.habit_id === habit.id && l.log_date === date)}
              weekTotal={0}
              fromWorkouts={data.credit?.(habit.id, date) ?? 0}
              onChange={(value) => onHabitChange(habit.id, value)}
            />
          );
        }
        if (habit) {
          const log = data.logs.find((l) => l.habit_id === habit.id && l.log_date === date);
          const p = habitProgress(habit, combinedValue(log, data.credit?.(habit.id, date) ?? 0), 0);
          const met = requirementMet(req, date, data);
          return (
            <li key={`${req.id}-${date}`} className="log-row">
              <div className="log-main">
                <span className={met ? "check-button checked static" : "check-button static"} aria-hidden="true">
                  {met ? "✓" : ""}
                </span>
                <div className="log-info">
                  <span className="habit-name">{req.label}</span>
                  <span className="muted small">
                    Linked to {habit.name}
                    {habit.tracking_type === "numeric"
                      ? ` · ${formatAmount(p.current)} / ${formatAmount(p.target)}${habit.unit ? ` ${habit.unit}` : ""}`
                      : met
                        ? " · Done"
                        : " · log it in your habits"}
                  </span>
                </div>
              </div>
            </li>
          );
        }
        return (
          <CheckItem
            key={`${req.id}-${date}`}
            req={req}
            checked={requirementMet(req, date, data)}
            onCheck={onCheck}
          />
        );
      })}
    </ul>
  );
}

function CheckItem({
  req,
  checked,
  onCheck,
}: {
  req: ChallengeRequirement;
  checked: boolean;
  onCheck: (requirementId: string, on: boolean) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      await onCheck(req.id, !checked);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="log-row">
      <div className="log-main">
        <button
          type="button"
          className={checked ? "check-button checked" : "check-button"}
          aria-pressed={checked}
          aria-label={checked ? `Mark "${req.label}" not done` : `Mark "${req.label}" done`}
          disabled={busy}
          onClick={toggle}
        >
          {checked ? "✓" : ""}
        </button>
        <div className="log-info">
          <span className="habit-name">{req.label}</span>
          <span className="muted small">{checked ? "Done" : "Not done"}</span>
        </div>
      </div>
      {error && <p className="log-footnote small error-text">{error}</p>}
    </li>
  );
}
