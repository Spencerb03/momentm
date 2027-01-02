"use client";
// A challenge's daily checklist for one day.
// - Unlinked requirements: a check button (saved in challenge_checks).
// - Linked requirements: the linked habit's own log row, so logging here also
//   logs the habit (and logging the habit on Today also completes this).
//   In `compact` mode (Today page, where the habit row is already shown)
//   linked items only show their status.

import { useState } from "react";
import HabitLogRow from "@/components/today/HabitLogRow";
import { requirementOn, workoutRequirement, goalHabit, isExempt, requirementMet, type ChallengeData } from "@/lib/challenges";
import { formatAmount, habitProgress } from "@/lib/progress";
import { combinedValue } from "@/lib/workoutCredit";
import type { ChallengeRequirement } from "@/lib/types";

export default function ChallengeChecklist({
  date,
  data,
  compact = false,
  onCheck,
  onHabitChange,
  onExempt,
}: {
  date: string;
  data: ChallengeData;
  compact?: boolean;
  onCheck: (requirementId: string, on: boolean) => Promise<void>;
  onHabitChange?: (habitId: string, value: number | null) => Promise<void>;
  /** Excuse / un-excuse a requirement for this day (not offered when omitted). */
  onExempt?: (requirementId: string, on: boolean) => Promise<void>;
}) {
  return (
    <ul className="log-list">
      {data.requirements.map((row) => {
        const req=requirementOn(row,date);
        // The linked habit, with the challenge's goal applied (e.g. 128 oz).
        const habit = goalHabit(req, data.habits);
        const exempt = isExempt(req, date, data);
        // Excuse is offered for items not done yet; excused items can be undone.
        const exemptControl =
          onExempt && (exempt || !requirementMet(req, date, data)) ? (
            <ExemptControl exempt={exempt} onExempt={(on) => onExempt(req.id, on)} />
          ) : null;
        if(req.workout_rule){
          const activity=workoutRequirement(req,date,data);
          return <li key={req.id} className="log-row">
            <div className="log-main">
              <span className={"check-button static"+(activity?.met || exempt?" checked":"")} aria-hidden>{activity?.met || exempt?"✓":activity?.pending?"–":""}</span>
              <div className="log-info"><span className="habit-name">{req.label}</span>
                <span className="muted small">{exempt?"Excused":activity?.text}</span>
              </div>
            </div>{exemptControl}
          </li>;
        }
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
              footer={exemptControl}
            />
          );
        }
        if (habit) {
          const log = data.logs.find((l) => l.habit_id === habit.id && l.log_date === date);
          const p = habitProgress(habit, combinedValue(log, data.credit?.(habit.id, date) ?? 0), 0, date);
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
                    {exempt ? (
                      <>
                        {" · "}
                        <span className="excused-text">Excused</span>
                      </>
                    ) : habit.tracking_type === "numeric"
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
            activity={workoutRequirement(req,date,data)}
            checked={requirementMet(req, date, data)}
            exempt={exempt}
            onCheck={onCheck}
            footer={exemptControl}
          />
        );
      })}
    </ul>
  );
}

function ExemptControl({ exempt, onExempt }: { exempt: boolean; onExempt: (on: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      await onExempt(!exempt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="muted small">
      {exempt && (
        <>
          <span className="excused-text">Excused for this day</span>
          {" · "}
        </>
      )}
      <button type="button" className="link-button small" disabled={busy} onClick={toggle}>
        {exempt ? "Undo" : "Excuse for this day"}
      </button>
      {error && <span className="error-text"> {error}</span>}
    </span>
  );
}

function CheckItem({
  activity,
  req,
  checked,
  exempt,
  onCheck,
  footer,
}: {
  exempt: boolean;
  footer: React.ReactNode;
  activity:ReturnType<typeof workoutRequirement>;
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
          disabled={busy || exempt || activity?.met}
          onClick={toggle}
        >
          {checked ? "✓" : ""}
        </button>
        <div className="log-info">
          <span className="habit-name">{req.label}</span>
          <span className="muted small">
            {exempt ? <span className="excused-text">Excused</span> : activity?.met ? activity.text : checked ? "Done" : activity?.text??"Not done"}
          </span>
        </div>
      </div>
      {footer && <div className="log-footnote">{footer}</div>}
      {error && <p className="log-footnote small error-text">{error}</p>}
    </li>
  );
}
