"use client";
// Log / edit form for one workout. Collects and checks input; the parent
// decides whether to create or update.

import { useState } from "react";
import SegmentedControl from "@/components/ui/SegmentedControl";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { useProfile } from "@/components/ProfileProvider";
import { preferredUnit } from "@/lib/profile";
import { todayKey } from "@/lib/dates";
import { lapsToDistance } from "@/lib/preferences";
import { usePrefs } from "@/lib/prefsStore";
import { ACTIVITIES, RATING_LABELS, activityInfo, validateWorkout } from "@/lib/workouts";
import type { Activity, DistanceUnit, Setting, WorkoutInput } from "@/lib/types";

export default function WorkoutForm({
  title,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  onDelete,
}: {
  title: string;
  initial: WorkoutInput;
  submitLabel: string;
  onSubmit: (input: WorkoutInput) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => Promise<void>;
}) {
  const [w, setW] = useState<WorkoutInput>(initial);
  // Number fields are kept as text so they can be empty while typing.
  const [durationText, setDurationText] = useState(String(initial.duration_minutes));
  const [distanceText, setDistanceText] = useState(initial.distance === null ? "" : String(initial.distance));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [lapsText, setLapsText] = useState("");
  // Swims: laps × pool length (Settings → General) fills in the distance.
  const poolLength = usePrefs().pool_length;

  const update = (changes: Partial<WorkoutInput>) => setW((cur) => ({ ...cur, ...changes }));
  const { profile } = useProfile();
  const units = activityInfo(w.activity).units;
  // Default unit from Profile & Settings (mi/km, pool yd/m).
  const defaultUnit = preferredUnit(w.activity, profile) ?? units[0] ?? null;
  const today = todayKey();

  function current(): WorkoutInput {
    return {
      ...w,
      duration_minutes: durationText.trim() === "" ? NaN : Number(durationText),
      distance: distanceText.trim() === "" ? null : Number(distanceText),
      distance_unit: w.distance_unit ?? defaultUnit,
    };
  }

  async function run(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const input = current();
    const problem = validateWorkout(input, today);
    if (problem) return setError(problem);
    run(() => onSubmit(input));
  }


  const ratingSelect = (field: "difficulty" | "enjoyment", label: string) => (
    <label className="field">
      <span>{label}</span>
      <select
        className="input"
        value={w[field] ?? ""}
        onChange={(e) => update({ [field]: e.target.value === "" ? null : Number(e.target.value) })}
      >
        <option value="">Not rated</option>
        {RATING_LABELS[field].map((text, i) => (
          <option key={i} value={i + 1}>
            {i + 1} – {text}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section className="card">
      <div className="card-header">
        <h2>{title}</h2>
      </div>

      <form className="form" onSubmit={handleSubmit}>
        <SegmentedControl<Activity>
          name="activity"
          label="Activity"
          value={w.activity}
          onChange={(v) => {
            // Switching activity: pick that activity's default distance unit.
            update({ activity: v, distance_unit: preferredUnit(v, profile) ?? activityInfo(v).units[0] ?? null });
          }}
          options={ACTIVITIES.map((a) => ({ value: a.key, label: a.label }))}
        />

        <div className="field-row">
          <label className="field">
            <span>Date</span>
            <input
              className="input"
              type="date"
              max={today}
              value={w.workout_date}
              onChange={(e) => update({ workout_date: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Duration (minutes)</span>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min={1}
              max={600}
              step={1}
              value={durationText}
              onChange={(e) => setDurationText(e.target.value)}
            />
          </label>
        </div>

        <div className="field-row">
          {w.activity === "swim" && poolLength !== null && (
            <label className="field">
              <span>Laps (optional)</span>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={0}
                value={lapsText}
                onChange={(e) => {
                  setLapsText(e.target.value);
                  const laps = Number(e.target.value);
                  if (e.target.value.trim() !== "" && Number.isFinite(laps) && laps >= 0) {
                    setDistanceText(String(lapsToDistance(laps, poolLength)));
                    update({ distance_unit: profile.pool_unit });
                  }
                }}
              />
              <span className="muted small">
                {poolLength} {profile.pool_unit} pool · fills in the distance
              </span>
            </label>
          )}
          {units.length > 0 && (
            <label className="field">
              <span>Distance (optional)</span>
              <div className="input-with-unit">
                <input
                  className="input"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={distanceText}
                  onChange={(e) => setDistanceText(e.target.value)}
                />
                <select
                  className="input"
                  aria-label="Distance unit"
                  value={w.distance_unit ?? defaultUnit ?? undefined}
                  onChange={(e) => update({ distance_unit: e.target.value as DistanceUnit })}
                >
                  {units.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </label>
          )}
          <label className="field">
            <span>Indoor / outdoor</span>
            <select
              className="input"
              value={w.setting ?? ""}
              onChange={(e) => update({ setting: (e.target.value || null) as Setting | null })}
            >
              <option value="">Not set</option>
              <option value="indoor">Indoor</option>
              <option value="outdoor">Outdoor</option>
            </select>
          </label>
        </div>

        <div className="field-row">
          {ratingSelect("difficulty", "Difficulty")}
          {ratingSelect("enjoyment", "Enjoyment")}
        </div>

        <label className="field">
          <span>Notes (optional)</span>
          <textarea
            className="input"
            rows={3}
            maxLength={1000}
            placeholder="How did it go? Sets, splits, anything worth remembering."
            value={w.notes ?? ""}
            onChange={(e) => update({ notes: e.target.value })}
          />
        </label>

        {error && (
          <p className="form-message" role="alert">
            {error}
          </p>
        )}

        <div className="card-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : submitLabel}
          </button>
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          {onDelete && (
            <ConfirmButton
              className="push-right"
              label="Delete"
              danger
              disabled={busy}
              question="Permanently delete this workout? This can't be undone."
              confirmLabel="Delete"
              onConfirm={() => run(onDelete)}
            />
          )}
        </div>
      </form>
    </section>
  );
}
