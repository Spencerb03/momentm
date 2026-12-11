"use client";
// Profile & preferences form: name, body stats, fitness profile, units.
// Saved to the profiles table; other pages read it through useProfile().

import { useState } from "react";
import Card from "@/components/Card";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { useProfile } from "@/components/ProfileProvider";
import { EXERCISES, SWIM_ELEMENTS } from "@/lib/generator";
import {
  cmToFeetInches,
  inchesToCm,
  kgToLb,
  lbToKg,
  normalizeProfile,
  validateProfile,
} from "@/lib/profile";
import type { EquipmentAccess, Profile, SkillLevel } from "@/lib/types";

const LEVELS: { value: SkillLevel; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

// Body stats are typed in the chosen unit system and stored as cm / kg.
type BodyText = { feet: string; inches: string; cm: string; weight: string };

function bodyText(p: Profile, imperial: boolean): BodyText {
  const fi = p.height_cm === null ? null : cmToFeetInches(p.height_cm);
  return {
    feet: fi ? String(fi.feet) : "",
    inches: fi ? String(fi.inches) : "",
    cm: p.height_cm === null ? "" : String(Math.round(p.height_cm)),
    weight: p.weight_kg === null ? "" : String(imperial ? kgToLb(p.weight_kg) : Math.round(p.weight_kg * 10) / 10),
  };
}

const num = (s: string) => (s.trim() === "" ? null : Number(s));

function bodyValues(t: BodyText, imperial: boolean): Pick<Profile, "height_cm" | "weight_kg"> {
  let height_cm: number | null;
  if (imperial) {
    const feet = num(t.feet);
    const inches = num(t.inches);
    height_cm = feet === null && inches === null ? null : inchesToCm((feet ?? 0) * 12 + (inches ?? 0));
  } else {
    height_cm = num(t.cm);
  }
  const w = num(t.weight);
  return { height_cm, weight_kg: w === null ? null : imperial ? lbToKg(w) : w };
}

export default function ProfileSettings() {
  const { profile, loaded, error: loadError, save } = useProfile();
  const [justSaved, setJustSaved] = useState(false);
  const [resets, setResets] = useState(0);
  if (!loaded) return <p className="muted">Loading profile…</p>;
  // The form remounts (starting clean) whenever the saved profile changes or
  // changes are discarded.
  return (
    <Form
      key={`${JSON.stringify(profile)}-${resets}`}
      initial={profile}
      loadError={loadError}
      justSaved={justSaved}
      onEdit={() => setJustSaved(false)}
      onDiscard={() => setResets((n) => n + 1)}
      save={async (p) => {
        await save(p);
        setJustSaved(true);
      }}
    />
  );
}

function Form({
  initial,
  loadError,
  justSaved,
  onEdit,
  onDiscard,
  save,
}: {
  initial: Profile;
  loadError: string;
  justSaved: boolean;
  onEdit: () => void;
  onDiscard: () => void;
  save: (p: Profile) => Promise<void>;
}) {
  const [p, setP] = useState<Profile>(initial);
  const imperial = p.distance_unit === "mi";
  const [body, setBody] = useState<BodyText>(() => bodyText(initial, initial.distance_unit === "mi"));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const update = (changes: Partial<Profile>) => {
    setP((cur) => ({ ...cur, ...changes }));
    onEdit();
  };
  const updateBody = (changes: Partial<BodyText>) => {
    setBody((cur) => ({ ...cur, ...changes }));
    onEdit();
  };

  // Unsaved changes? Settings are compared as saved; body stats as typed
  // (so unit rounding alone never counts as a change).
  const settings = (x: Profile) =>
    JSON.stringify({ ...normalizeProfile(x), avoid: [...x.avoid].sort(), height_cm: 0, weight_kg: 0 });
  const dirty =
    settings(p) !== settings(initial) || JSON.stringify(body) !== JSON.stringify(bodyText(initial, imperial));

  // Switching mi/km also switches body stats between imperial and metric.
  function setDistanceUnit(unit: Profile["distance_unit"]) {
    const values = bodyValues(body, imperial);
    setBody(bodyText({ ...p, ...values }, unit === "mi"));
    update({ distance_unit: unit });
  }

  const toggleAvoid = (name: string) =>
    update({ avoid: p.avoid.includes(name) ? p.avoid.filter((n) => n !== name) : [...p.avoid, name] });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Profile = { ...p, ...bodyValues(body, imperial) };
    const problem = validateProfile(next);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      await save(next); // the form then remounts with the saved values
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
      setBusy(false);
    }
  }

  const strengthNames = [...new Set(EXERCISES.map((x) => x.name))].sort();

  return (
    <form className="stack" onSubmit={submit} noValidate>
      {loadError && (
        <p className="form-message" role="alert">
          {loadError}
        </p>
      )}

      <Card title="About you">
        <div className="form">
          <label className="field">
            <span>Display name (optional)</span>
            <input
              className="input"
              value={p.display_name ?? ""}
              maxLength={40}
              placeholder="Used in the Today greeting"
              onChange={(e) => update({ display_name: e.target.value })}
            />
          </label>
          <div className="field-row">
            {imperial ? (
              <div className="field">
                <span>Height (optional)</span>
                <div className="input-with-unit">
                  <input
                    className="input"
                    type="number"
                    min={0}
                    aria-label="Height, feet"
                    value={body.feet}
                    onChange={(e) => updateBody({ feet: e.target.value })}
                  />
                  <span className="muted small">ft</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={11}
                    aria-label="Height, inches"
                    value={body.inches}
                    onChange={(e) => updateBody({ inches: e.target.value })}
                  />
                  <span className="muted small">in</span>
                </div>
              </div>
            ) : (
              <label className="field">
                <span>Height (optional)</span>
                <div className="input-with-unit">
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={body.cm}
                    onChange={(e) => updateBody({ cm: e.target.value })}
                  />
                  <span className="muted small">cm</span>
                </div>
              </label>
            )}
            <label className="field">
              <span>Weight (optional)</span>
              <div className="input-with-unit">
                <input
                  className="input"
                  type="number"
                  min={0}
                  step="any"
                  value={body.weight}
                  onChange={(e) => updateBody({ weight: e.target.value })}
                />
                <span className="muted small">{imperial ? "lb" : "kg"}</span>
              </div>
            </label>
          </div>
        </div>
      </Card>

      <Card title="Fitness profile">
        <div className="form">
          <p className="muted small">The workout generator starts with these settings.</p>
          <div className="field-row">
            <label className="field">
              <span>Strength experience</span>
              <select
                className="input"
                value={p.strength_level}
                onChange={(e) => update({ strength_level: e.target.value as SkillLevel })}
              >
                {LEVELS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Swim experience</span>
              <select
                className="input"
                value={p.swim_level}
                onChange={(e) => update({ swim_level: e.target.value as SkillLevel })}
              >
                {LEVELS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <SegmentedControl<EquipmentAccess>
            name="equipment"
            label="Equipment you have"
            value={p.equipment}
            onChange={(v) => update({ equipment: v })}
            options={[
              { value: "bodyweight", label: "Bodyweight only" },
              { value: "dumbbells", label: "Dumbbells" },
              { value: "gym", label: "Full gym" },
            ]}
          />
          <details className="avoid-picker">
            <summary>Exercises to avoid ({p.avoid.length} selected)</summary>
            <p className="muted small">Pre-selected in the generator&apos;s avoid list (e.g. for injuries).</p>
            <p className="group-title">Strength</p>
            <div className="avoid-grid">
              {strengthNames.map((n) => (
                <label key={n} className="check-label">
                  <input type="checkbox" checked={p.avoid.includes(n)} onChange={() => toggleAvoid(n)} />
                  {n}
                </label>
              ))}
            </div>
            <p className="group-title">Swim</p>
            <div className="avoid-grid">
              {SWIM_ELEMENTS.map((n) => (
                <label key={n} className="check-label">
                  <input type="checkbox" checked={p.avoid.includes(n)} onChange={() => toggleAvoid(n)} />
                  {n}
                </label>
              ))}
            </div>
          </details>
        </div>
      </Card>

      <Card title="Units">
        <div className="form">
          <SegmentedControl<Profile["distance_unit"]>
            name="distance-unit"
            label="Distance (walk, run, cycle) and body stats"
            value={p.distance_unit}
            onChange={setDistanceUnit}
            options={[
              { value: "mi", label: "Miles · ft/in · lb" },
              { value: "km", label: "Kilometers · cm · kg" },
            ]}
          />
          <SegmentedControl<Profile["pool_unit"]>
            name="pool-unit"
            label="Swim distance / pool"
            value={p.pool_unit}
            onChange={(v) => update({ pool_unit: v })}
            options={[
              { value: "yd", label: "Yards" },
              { value: "m", label: "Meters" },
            ]}
          />
          <p className="muted small">New workouts default to these units. Past workouts keep the units they were logged in.</p>
        </div>
      </Card>

      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}
      {dirty ? (
        <div className="card-actions save-bar">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save profile"}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={onDiscard}>
            Discard
          </button>
          <span className="muted small">You have unsaved changes.</span>
        </div>
      ) : (
        justSaved && <p className="muted small">Saved ✓</p>
      )}
    </form>
  );
}
