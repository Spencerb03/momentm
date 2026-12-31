"use client";
import { useFormDraft } from "./useFormDraft";
import { planLabel } from "@/lib/workouts";
import type { Entry } from "@/lib/drafts";
import type { PlanFields } from "@/lib/workoutDrafts";
// Plan a workout: one-time on a date, or repeating on chosen weekdays.
// Optional start time (without one it's "any time that day" and isn't sent to
// the phone calendar), duration and short note; can start from a favorite.

import { WorkoutTiming } from "../settings/WorkoutTiming";
import { useState } from "react";
import SegmentedControl from "@/components/ui/SegmentedControl";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { todayKey, weekdayOrder } from "@/lib/dates";
import { WEEKDAYS, planTime, validatePlan } from "@/lib/schedule";
import { ACTIVITIES, activityInfo, describeWorkout } from "@/lib/workouts";
import type { Activity, PlannedWorkoutInput, Workout } from "@/lib/types";

type Kind = "repeat" | "once";

export default function PlanForm({
  title, resume, editId,
  initial,
  favorites,
  onSubmit,
  onCancel,
  onDelete,
}: {
  title: string; resume?:Entry; editId?:string;
  initial: PlannedWorkoutInput;
  favorites: Workout[];
  onSubmit: (input: PlannedWorkoutInput, recordId:string) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => Promise<void>;
}) {
  const restored = (resume?.content?.fields as PlanFields|undefined)?.plan;
  const [setting, setSetting] = useState<"indoor" | "outdoor">(restored ? restored.setting : initial.setting ?? "indoor");
  const [activity, setActivity] = useState<Activity>(restored ? restored.activity : initial.activity);
  const [kind, setKind] = useState<Kind>(restored ? restored.kind : initial.plan_date ? "once" : "repeat");
  const [date, setDate] = useState(restored ? restored.date : initial.plan_date ?? initial.start_date);
  const [weekdays, setWeekdays] = useState<number[]>(restored ? restored.weekdays : initial.weekdays ?? []);
  const [start, setStart] = useState(restored ? restored.start : initial.start_date);
  const [time, setTime] = useState(restored ? restored.time : planTime(initial) ?? "");
  const [duration, setDuration] = useState(restored ? restored.duration :
    initial.duration_minutes === null ? "" : String(initial.duration_minutes),
  );
  const [reminder, setReminder] = useState(restored ? restored.reminder : initial.reminder ?? null);
  const [distance, setDistance] = useState(restored ? restored.distance : initial.distance?.toString() ?? "");
  const [unit, setUnit] = useState(restored ? restored.unit : initial.distance_unit);
  const units = activityInfo(activity).units;
  const [note, setNote] = useState(restored ? restored.note : initial.note ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const draft=useFormDraft("plan",planLabel({activity,setting}),{initial,plan:{setting,activity,kind,date,weekdays,start,time,duration,reminder,distance,unit,note}},resume,editId);
  const toggleDay = (d: number) =>
    setWeekdays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));

  function applyFavorite(id: string) {
    const fav = favorites.find((f) => f.id === id);
    if (!fav) return;
    setDistance(fav.distance?.toString() ?? "");
    setUnit(fav.distance_unit);
    setActivity(fav.activity);
    setSetting(fav.setting ?? "indoor");
    setDuration(String(fav.duration_minutes));
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // "Repeats weekly" with no days picked = a one-time workout on the start date.
    const once = kind === "once" || weekdays.length === 0;
    const onceDate = kind === "once" ? date : start;
    const input: PlannedWorkoutInput = {
      reminder,
      distance: units.length && distance ? Number(distance) : null,
      distance_unit: unit && units.includes(unit) ? unit : (units[0] ?? null),
      activity,
      setting: activity === "cycle" ? setting : null,
      duration_minutes: duration.trim() === "" ? null : Number(duration),
      note: note.trim() || null,
      plan_date: once ? onceDate : null,
      weekdays: once ? null : weekdays,
      start_date: once ? onceDate : start,
      start_time: time || null,
    };
    const problem = validatePlan(input);
    if (problem) return setError(problem);
    run(() => draft.finish(()=>onSubmit(input,draft.recordId)));
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2>{title}</h2>
      </div>
      <form className="form card-body" onSubmit={submit} noValidate>
        {resume && (kind==="once"?date:start)<todayKey() && <button type="button" className="btn"
          onClick={()=>kind==="once"?setDate(todayKey()):setStart(todayKey())}>Reschedule for today</button>}
        {favorites.length > 0 && (
          <label className="field">
            <span>Start from a favorite (optional)</span>
            <select className="input" value="" onChange={(e) => applyFavorite(e.target.value)}>
              <option value="">Choose a favorite…</option>
              {favorites.map((f) => (
                <option key={f.id} value={f.id}>
                  {activityInfo(f.activity).label}: {describeWorkout(f)}
                </option>
              ))}
            </select>
          </label>
        )}

        <SegmentedControl<Activity>
          name="plan-activity"
          label="Activity"
          value={activity}
          onChange={(v) => {
            setDistance("");
            setActivity(v);
          }}
          options={ACTIVITIES.map((a) => ({ value: a.key, label: a.label }))}
        />

        {activity === "cycle" && (
          <SegmentedControl<"indoor" | "outdoor">
            name="plan-setting"
            label="Cycling location"
            value={setting}
            onChange={setSetting}
            options={[
              { value: "indoor", label: "Indoor" },
              { value: "outdoor", label: "Outdoor" },
            ]}
          />
        )}

        <SegmentedControl<Kind>
          name="plan-kind"
          label="When"
          value={kind}
          onChange={setKind}
          options={[
            { value: "repeat", label: "Repeats weekly" },
            { value: "once", label: "One time" },
          ]}
        />

        {kind === "repeat" ? (
          <>
            <fieldset className="field">
              <legend>Days</legend>
              <div className="weekday-picker">
                {weekdayOrder().map((d) => {
                  const label = WEEKDAYS[d];
                  const on = weekdays.includes(d);
                  return (
                    <button
                      key={label}
                      type="button"
                      className={on ? "btn btn-small selected" : "btn btn-small"}
                      aria-pressed={on}
                      onClick={() => toggleDay(d)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              {weekdays.length === 0 && (
                <p className="muted small">No days picked: it will be a one-time workout on the start date.</p>
              )}
            </fieldset>
            <label className="field">
              <span>{weekdays.length === 0 ? "Date" : "Starting"}</span>
              <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
          </>
        ) : (
          <label className="field">
            <span>Date</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        )}

        {units.length > 0 && (
          <div className="field-row plan-timing">
            <label className="field">
              Planned distance
              <input
                type="text"
                inputMode="decimal"
                className="input"
                placeholder="Optional"
                value={distance}
                onChange={(e) => setDistance(e.target.value)}
              />
            </label>
            <label className="field">
              Unit
              <select
                className="input"
                value={unit && units.includes(unit) ? unit : units[0]}
                onChange={(e) => setUnit(e.target.value as typeof unit)}
              >
                {units.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div className="field-row plan-timing">
          <label className="field">
            <span>Start time (optional)</span>
            <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            <span className="muted small">
              {time
                ? "Shows in your phone calendar if calendar sync is on."
                : "No time: any time that day, kept in MOMENTM only."}
            </span>
          </label>
          <label className="field">
            <span>Duration (optional)</span>
            <div className="input-with-unit">
              <input
                className="input"
                type="number"
                min={1}
                max={600}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
              <span className="muted small">min</span>
            </div>
          </label>
          <label className="field">
            <span>Note (optional)</span>
            <input
              className="input"
              maxLength={80}
              placeholder="e.g. Leg day"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>

        {title === "Plan a workout" && (
          <details>
            <summary>Quick reminder test</summary>
            <p className="small">
              Set a one-time workout 7 minutes from now. Save the plan to receive alerts in about 2 and 7 minutes.
              Start it after the first to test cancellation. This creates a real plan you can delete afterward.
            </p>
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                const d = new Date(Date.now() + 7 * 60000);
                setKind("once");
                setDate(
                  [
                    d.getFullYear(),
                    String(d.getMonth() + 1).padStart(2, "0"),
                    String(d.getDate()).padStart(2, "0"),
                  ].join("-"),
                );
                setTime(d.toTimeString().slice(0, 5));
                setReminder({ leads: [5, 0], late: 0 });
              }}
            >
              Use test timing
            </button>
          </details>
        )}
        {time ? (
          <>
            <WorkoutTiming value={reminder} change={setReminder} inherit="Use activity or account defaults" />
            <small>
              Requires Workouts in notification settings.
              {kind === "repeat" ? " Change one date in This Week." : ""}
            </small>
          </>
        ) : (
          <small>Set a start time to use reminders.</small>
        )}
        {draft.status && <small role="status">{draft.status}</small>}
        {error && (
          <p className="form-message" role="alert">
            {error}
          </p>
        )}

        <div className="card-actions">
          <button type="submit" className="btn btn-primary" disabled={busy || draft.disabled}>
            {busy ? "Saving…" : "Save plan"}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={onCancel}>
            Close
          </button>
          {onDelete && (
            <ConfirmButton
              className="push-right"
              label="Delete plan"
              danger
              disabled={busy}
              question={
                kind === "repeat" ? "Delete this repeating plan from every week?" : "Delete this planned workout?"
              }
              confirmLabel="Delete"
              onConfirm={() => run(()=>draft.finish(onDelete))}
            />
          )}
        </div>
      </form>
    </section>
  );
}
