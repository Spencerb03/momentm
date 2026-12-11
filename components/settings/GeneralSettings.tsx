"use client";
// Settings → General: units, week start, workout defaults, pool length,
// motivational messages, completion animations, and reduced motion. These
// fill in defaults around the app; each entry can still be changed.
// Distance and pool units are saved on the profile (as before); the rest in
// profiles.preferences. Both apply on this device right away.

import { useEffect, useState } from "react";
import Link from "next/link";
import Card from "@/components/Card";
import ConfirmButton from "@/components/ui/ConfirmButton";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { useProfile } from "@/components/ProfileProvider";
import {
  getPreferences,
  prefsError,
  savePreferences,
} from "@/lib/data/preferences";
import {
  DEFAULT_PREFS,
  HYDRATION_UNITS,
  UNIT_SYSTEMS,
  unitSystem,
  validatePrefsInput,
  type HeightUnit,
  type HydrationUnit,
  type Preferences,
  type UnitSystem,
  type WeekStart,
  type WeightUnit,
} from "@/lib/preferences";
import { applyPrefs, cachedPrefs } from "@/lib/prefsStore";
import { DEFAULT_PROFILE } from "@/lib/profile";
import { RATING_LABELS } from "@/lib/workouts";
import type { Profile } from "@/lib/types";

type Units = Pick<Profile, "distance_unit" | "pool_unit">;
type Draft = {
  prefs: Preferences;
  units: Units;
  duration: string;
  pool: string;
};

const toDraft = (prefs: Preferences, units: Units): Draft => ({
  prefs,
  units,
  duration: String(prefs.default_duration),
  pool: prefs.pool_length === null ? "" : String(prefs.pool_length),
});

/** The draft's typed values folded into the preferences. */
const finalPrefs = (d: Draft): Preferences => ({
  ...d.prefs,
  default_duration: Number(d.duration),
  pool_length: d.pool.trim() === "" ? null : Number(d.pool),
});

export default function GeneralSettings() {
  const { profile, loaded, save: saveProfile } = useProfile();
  const units: Units = {
    distance_unit: profile.distance_unit,
    pool_unit: profile.pool_unit,
  };
  const [savedPrefs, setSavedPrefs] = useState<Preferences>(cachedPrefs);
  const [draft, setDraft] = useState<Draft>(() => toDraft(savedPrefs, units));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // The account's copy wins over this device's cache.
  useEffect(() => {
    getPreferences()
      .then((p) => {
        if (!p) return;
        setSavedPrefs(p);
        setDraft((d) => toDraft(p, d.units));
      })
      .catch((err: Error) => setNotice(err.message));
  }, []);

  // Once the profile loads, pick up its distance/pool units.
  const [unitsSeen, setUnitsSeen] = useState(loaded);
  if (loaded && !unitsSeen) {
    setUnitsSeen(true);
    setDraft((d) => ({ ...d, units }));
  }

  const saved = toDraft(savedPrefs, units);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const setPrefs = (next: Partial<Preferences>) => {
    setDraft((d) => ({ ...d, prefs: { ...d.prefs, ...next } }));
    setError("");
  };
  const setUnits = (next: Partial<Units>) =>
    setDraft((d) => ({ ...d, units: { ...d.units, ...next } }));

  async function save(d: Draft, done = "Saved ✓") {
    const problem = validatePrefsInput(d.duration, d.pool);
    if (problem) return setError(problem);
    const prefs = finalPrefs(d);
    setBusy(true);
    setError("");
    applyPrefs(prefs); // this device, right away
    const problems: string[] = [];
    try {
      await savePreferences(prefs);
    } catch (err) {
      problems.push(prefsError((err as Error).message));
    }
    if (
      d.units.distance_unit !== profile.distance_unit ||
      d.units.pool_unit !== profile.pool_unit
    ) {
      try {
        await saveProfile({ ...profile, ...d.units });
      } catch (err) {
        problems.push((err as Error).message);
      }
    }
    setSavedPrefs(prefs);
    setDraft(toDraft(prefs, d.units));
    setNotice(
      problems.length ? `Applied on this device. ${problems.join(" ")}` : done,
    );
    setBusy(false);
  }

  const p = draft.prefs;
  const poolUnit = draft.units.pool_unit;

  // Imperial / Metric sets all five units; anything mixed shows as Custom.
  const system = unitSystem({ ...draft.units, ...p });
  function chooseSystem(s: UnitSystem) {
    if (s === "custom") return; // Custom is just the label for mixed units
    const { distance_unit, pool_unit, ...prefUnits } = UNIT_SYSTEMS[s];
    setPrefs(prefUnits);
    setUnits({ distance_unit, pool_unit });
  }

  return (
    <Card title="General">
      <div className="general-grid">
        <section className="stack-tight">
          <h3 className="settings-subtitle">Units</h3>
          <SegmentedControl<UnitSystem>
            name="unit-system"
            label="Measurement system"
            value={system}
            onChange={chooseSystem}
            options={[
              { value: "imperial", label: "Imperial" },
              { value: "metric", label: "Metric" },
              { value: "custom", label: "Custom" },
            ]}
          />
          <p className="muted small">
            Sets every unit below at once. Change any single unit and this shows Custom.
          </p>
          <SegmentedControl<WeightUnit>
            name="weight-unit"
            label="Weight"
            value={p.weight_unit}
            onChange={(weight_unit) => setPrefs({ weight_unit })}
            options={[
              { value: "lb", label: "Pounds (lb)" },
              { value: "kg", label: "Kilograms (kg)" },
            ]}
          />
          <SegmentedControl<HeightUnit>
            name="height-unit"
            label="Height"
            value={p.height_unit}
            onChange={(height_unit) => setPrefs({ height_unit })}
            options={[
              { value: "ft_in", label: "Feet & inches" },
              { value: "cm", label: "Centimeters" },
            ]}
          />
          <SegmentedControl<Profile["distance_unit"]>
            name="distance-unit"
            label="Distance (walk, run, cycle)"
            value={draft.units.distance_unit}
            onChange={(distance_unit) => setUnits({ distance_unit })}
            options={[
              { value: "mi", label: "Miles" },
              { value: "km", label: "Kilometers" },
            ]}
          />
          <SegmentedControl<Profile["pool_unit"]>
            name="pool-unit"
            label="Swimming"
            value={poolUnit}
            onChange={(pool_unit) => setUnits({ pool_unit })}
            options={[
              { value: "yd", label: "Yards" },
              { value: "m", label: "Meters" },
            ]}
          />
          <label className="field">
            <span>Pool length (optional)</span>
            <div className="input-with-unit">
              <input
                className="input"
                type="number"
                inputMode="decimal"
                min={5}
                max={200}
                placeholder={poolUnit === "yd" ? "e.g. 25" : "e.g. 50"}
                value={draft.pool}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, pool: e.target.value }))
                }
              />
              <span className="muted small">{poolUnit}</span>
            </div>
            <span className="muted small">
              Swim workouts get a Laps box that fills in the distance.
            </span>
          </label>
          <SegmentedControl<HydrationUnit>
            name="hydration-unit"
            label="Hydration"
            value={p.hydration_unit}
            onChange={(hydration_unit) => setPrefs({ hydration_unit })}
            options={HYDRATION_UNITS}
          />
          <p className="muted small">
            Saved weights and heights convert automatically. New workouts and
            hydration habits start in these units; past entries keep theirs.
          </p>
        </section>

        <section className="stack-tight">
          <h3 className="settings-subtitle">Tracking</h3>
          <SegmentedControl<`${WeekStart}`>
            name="week-start"
            label="Week starts on"
            value={`${p.week_start}`}
            onChange={(v) => setPrefs({ week_start: v === "0" ? 0 : 1 })}
            options={[
              { value: "0", label: "Sunday" },
              { value: "1", label: "Monday" },
            ]}
          />
          <p className="muted small">
            Used everywhere weeks are counted: weekly habits, streaks, charts,
            the journal, and the schedule.
          </p>

          <h3 className="settings-subtitle">Workout defaults</h3>
          <div className="field-row">
            <label className="field">
              <span>Default duration</span>
              <div className="input-with-unit">
                <input
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={600}
                  value={draft.duration}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, duration: e.target.value }))
                  }
                />
                <span className="muted small">min</span>
              </div>
            </label>
            <label className="field">
              <span>Default intensity</span>
              <select
                className="input"
                value={p.default_difficulty ?? ""}
                onChange={(e) =>
                  setPrefs({
                    default_difficulty:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              >
                <option value="">None (rate each workout)</option>
                {RATING_LABELS.difficulty.map((label, i) => (
                  <option key={label} value={i + 1}>
                    {i + 1} · {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="muted small">
            Equipment and experience levels for the workout generator are on
            your{" "}
            <Link href="/profile" className="link-button">
              Profile
            </Link>
            .
          </p>

          <h3 className="settings-subtitle">Motivation & motion</h3>
          <label className="order-check">
            <input
              type="checkbox"
              checked={p.show_motivation}
              onChange={(e) => setPrefs({ show_motivation: e.target.checked })}
            />
            Show motivational messages
          </label>
          <label className="order-check">
            <input
              type="checkbox"
              checked={p.show_animations}
              onChange={(e) => setPrefs({ show_animations: e.target.checked })}
            />
            Show completion animations
          </label>
          <label className="order-check">
            <input
              type="checkbox"
              checked={p.reduce_motion}
              onChange={(e) => setPrefs({ reduce_motion: e.target.checked })}
            />
            Reduce motion
          </label>
          <p className="muted small">
            Reduce motion turns off animations and smooth movement everywhere.
            MOMENTM also follows your device&apos;s reduce-motion setting.
          </p>
        </section>
      </div>

      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}

      {dirty ? (
        <div className="card-actions save-bar">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => save(draft)}
          >
            {busy ? "Saving…" : "Save & apply"}
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => setDraft(saved)}
          >
            Discard
          </button>
          <span className="muted small">You have unsaved changes.</span>
        </div>
      ) : (
        <div className="card-actions">
          <ConfirmButton
            label="Reset to defaults"
            question="Reset all general settings (units, week start, workout defaults, motion) to the defaults?"
            confirmLabel="Reset"
            disabled={busy}
            onConfirm={() =>
              save(
                toDraft(DEFAULT_PREFS, {
                  distance_unit: DEFAULT_PROFILE.distance_unit,
                  pool_unit: DEFAULT_PROFILE.pool_unit,
                }),
                "Reset to defaults ✓",
              )
            }
          />
          {notice && <span className="muted small">{notice}</span>}
        </div>
      )}
    </Card>
  );
}
