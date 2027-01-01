"use client";
// Create / edit form for a single habit. It only collects and checks input;
// the parent decides what to do on save (create or update).

import type {Entry} from "@/lib/drafts";
import {useFormDraft} from "../workouts/useFormDraft";
import HabitReminderEditor from "./HabitReminderEditor";
import { useState } from "react";
import SegmentedControl from "@/components/ui/SegmentedControl";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { ACTIVITIES } from "@/lib/workouts";
import { usePrefs } from "@/lib/prefsStore";
import { describeMeasure, workoutMeasure } from "@/lib/workoutCredit";
import {
  PRESET_CATEGORIES,
  describeGoal,
  isPresetCategory,
  normalizeHabit,
  validateHabit,
} from "@/lib/habits";
import type { Frequency, GoalDirection, HabitInput, TrackingType } from "@/lib/types";

const CUSTOM = "__custom";

export default function HabitForm({
  resume,editId,
  title,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  onDelete,
}: {
  resume?:Entry;editId?:string;
  title: string;
  initial: HabitInput;
  submitLabel: string;
  onSubmit: (input: HabitInput,recordId:string) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => Promise<void>;
}) {
  const saved=resume?.content?.fields as {habit:HabitInput;categoryChoice:string;targetText:string}|undefined;
  // A test push must be explicitly requested in the current session.
  const [test,setTest]=useState(false);
  const [habit, setHabit] = useState<HabitInput>(saved?.habit??normalizeHabit(initial));
  const hydrationUnit = usePrefs().hydration_unit;
  const [categoryChoice, setCategoryChoice] = useState(
    saved?.categoryChoice??(isPresetCategory(initial.category) ? initial.category : CUSTOM),
  );
  // Kept as text so the field can be temporarily empty while typing.
  const [targetText, setTargetText] = useState(saved?.targetText??String(initial.target));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const draft=useFormDraft("habit",habit.name.trim()||"Untitled habit",{habit,categoryChoice,targetText},resume,editId);
  const update = (changes: Partial<HabitInput>) => setHabit((h) => ({ ...h, ...changes }));

  const current: HabitInput = normalizeHabit({
    ...habit,
    target: targetText.trim() === "" ? NaN : Number(targetText),
  });
  const isCheckbox = habit.tracking_type === "checkbox";
  const showGoal = !(isCheckbox && habit.frequency === "daily");

  // Workout counting (only for checkbox habits or time/distance units).
  const measure = workoutMeasure(habit);
  const picks = habit.workout_activities ?? null;
  const counting = picks !== null;
  const anyActivity = !!picks?.includes("any");
  const toggleActivity = (key: string) =>
    update({
      workout_activities: picks?.includes(key) ? picks.filter((k) => k !== key) : [...(picks ?? []), key],
    });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem =
      validateHabit(current) ??
      (measure && counting && picks.length === 0 ? "Pick at least one activity, or turn off workout counting." : null);
    if (problem) return setError(problem);
    setError("");
    setBusy(true);
    try {
      await draft.finish(()=>onSubmit({...current,reminder_test:test&&current.goal_direction==="at_least"?new Date().toISOString():undefined},draft.recordId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!onDelete) return;
    setBusy(true);
    try {
      await draft.finish(onDelete);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2>{title}</h2>
      </div>

      {draft.status && <small role="status">{draft.status}</small>}
      <form className="form" onSubmit={handleSubmit}>
        <label className="field">
          <span>Name</span>
          <input
            className="input"
            value={habit.name}
            maxLength={80}
            placeholder="e.g. Drink water, Read, Make bed"
            onChange={(e) => update({ name: e.target.value })}
            autoFocus
          />
        </label>

        <div className="field-row">
          <label className="field">
            <span>Category</span>
            <select
              className="input"
              value={categoryChoice}
              onChange={(e) => {
                const v = e.target.value;
                setCategoryChoice(v);
                // Hydration habits start in the unit from Settings → General
                // (only when no unit has been typed yet).
                const fillUnit = v === "hydration" && !(habit.unit ?? "").trim();
                update({ category: v === CUSTOM ? "" : v, ...(fillUnit && { unit: hydrationUnit }) });
              }}
            >
              {PRESET_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
              <option value={CUSTOM}>Custom…</option>
            </select>
          </label>
          {categoryChoice === CUSTOM && (
            <label className="field">
              <span>Custom category</span>
              <input
                className="input"
                value={habit.category}
                maxLength={40}
                placeholder="e.g. Mindfulness"
                onChange={(e) => update({ category: e.target.value })}
              />
            </label>
          )}
        </div>

        <SegmentedControl<TrackingType>
          name="tracking_type"
          label="Track it as"
          value={habit.tracking_type}
          onChange={(v) => {
            update({ tracking_type: v });
            // Switching a new habit to "Amount": start with an empty target so the
            // user types the real amount instead of keeping the default of 1.
            if (v === "numeric" && targetText === "1" && !initial.name) setTargetText("");
          }}
          options={[
            { value: "checkbox", label: "Checkbox (done / not done)" },
            { value: "numeric", label: "Amount (number)" },
          ]}
        />

        <SegmentedControl<Frequency>
          name="frequency"
          label="Frequency"
          value={habit.frequency}
          onChange={(v) => update({ frequency: v })}
          options={[
            { value: "daily", label: "Daily" },
            { value: "weekly", label: "Weekly" },
          ]}
        />

        {showGoal && (
          <div className="field-row">
            <label className="field">
              <span>Goal</span>
              <select
                className="input"
                value={habit.goal_direction}
                onChange={(e) => update({ goal_direction: e.target.value as GoalDirection })}
              >
                <option value="at_least">At least (minimum)</option>
                <option value="at_most">At most (maximum)</option>
              </select>
            </label>
            <label className="field">
              <span>{isCheckbox ? "Times per week" : "Target"}</span>
              <input
                className="input"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                placeholder={isCheckbox ? "3" : "e.g. 100"}
                value={targetText}
                onChange={(e) => setTargetText(e.target.value)}
              />
            </label>
            {!isCheckbox && (
              <label className="field">
                <span>Unit</span>
                <input
                  className="input"
                  value={habit.unit ?? ""}
                  maxLength={20}
                  placeholder={habit.category === "hydration" ? hydrationUnit : "oz, minutes…"}
                  onChange={(e) => update({ unit: e.target.value })}
                />
              </label>
            )}
          </div>
        )}

        {showGoal && !isCheckbox && (
          <p className="muted small">e.g. Target 100, Unit oz → &ldquo;At least 100 oz per day&rdquo;</p>
        )}

        <p className="goal-preview">
          Goal: <strong>{validateHabit(current) ? "…" : describeGoal(current)}</strong>
        </p>

        {measure ? (
          <fieldset className="field">
            <legend>Workouts</legend>
            <label className="check-label">
              <input
                type="checkbox"
                checked={counting}
                onChange={(e) => update({ workout_activities: e.target.checked ? ["any"] : null })}
              />
              Count logged workouts toward this habit
            </label>
            {counting && (
              <>
                <p className="muted small">{describeMeasure(measure, habit.frequency === "weekly")}</p>
                <div className="activity-picks">
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={anyActivity}
                      onChange={() => update({ workout_activities: anyActivity ? [] : ["any"] })}
                    />
                    Any activity
                  </label>
                  {!anyActivity &&
                    ACTIVITIES.map((a) => (
                      <label key={a.key} className="check-label">
                        <input
                          type="checkbox"
                          checked={!!picks?.includes(a.key)}
                          onChange={() => toggleActivity(a.key)}
                        />
                        {a.label}
                      </label>
                    ))}
                </div>
              </>
            )}
          </fieldset>
        ) : (
          !isCheckbox &&
          habit.category === "exercise" && (
            <p className="muted small">To count workouts toward this habit, use minutes, hours, mi, km, yd or m as the unit.</p>
          )
        )}

        <HabitReminderEditor habit={habit} update={update} test={test} setTest={setTest}/>
        {error && (
          <p className="form-message" role="alert">
            {error}
          </p>
        )}

        <div className="card-actions">
          <button type="submit" className="btn btn-primary" disabled={busy || draft.disabled}>
            {busy ? "Saving…" : submitLabel}
          </button>
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            {draft.status?"Close":"Cancel"}
          </button>
          {onDelete && (
            <ConfirmButton
              className="push-right"
              label="Delete"
              danger
              disabled={busy || draft.disabled}
              question={`Permanently delete "${habit.name}"? This also deletes its history and can't be undone. (To keep its history, archive it instead.)`}
              confirmLabel="Delete"
              onConfirm={handleDelete}
            />
          )}
        </div>
      </form>
    </section>
  );
}
