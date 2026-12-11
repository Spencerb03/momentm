"use client";
// Profile form: name, body stats, and fitness profile. Saved to the profiles
// table; other pages read it through useProfile(). Units are chosen in
// Settings → General (body stats are typed in those units, stored as cm/kg).

import { useEffect, useState } from "react";
import Card from "@/components/Card";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Link from "next/link";
import { useProfile } from "@/components/ProfileProvider";
import { usePrefs } from "@/lib/prefsStore";
import { logProfileWeight } from "@/lib/data/weights";
import { todayKey } from "@/lib/dates";
import { showWeight, toKg } from "@/lib/weight";
import { EXERCISES, SWIM_ELEMENTS } from "@/lib/generator";
import {
  cmToFeetInches,
  inchesToCm,
  normalizeProfile,
  validateProfile,
} from "@/lib/profile";
import type { EquipmentAccess, Profile, SkillLevel } from "@/lib/types";

const LEVELS: { value: SkillLevel; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

// Body stats are typed in the chosen units and stored as cm / kg.
type BodyText = { feet: string; inches: string; cm: string; weight: string };
type BodyUnits = { feetInches: boolean; pounds: boolean };

function bodyText(p: Profile, { pounds }: BodyUnits): BodyText {
  const fi = p.height_cm === null ? null : cmToFeetInches(p.height_cm);
  return {
    feet: fi ? String(fi.feet) : "",
    inches: fi ? String(fi.inches) : "",
    cm: p.height_cm === null ? "" : String(Math.round(p.height_cm)),
    weight:
      p.weight_kg === null
        ? ""
        : String(showWeight(p.weight_kg, pounds ? "lb" : "kg")),
  };
}

const num = (s: string) => (s.trim() === "" ? null : Number(s));

function bodyValues(
  t: BodyText,
  { feetInches, pounds }: BodyUnits,
): Pick<Profile, "height_cm" | "weight_kg"> {
  let height_cm: number | null;
  if (feetInches) {
    const feet = num(t.feet);
    const inches = num(t.inches);
    height_cm =
      feet === null && inches === null
        ? null
        : inchesToCm((feet ?? 0) * 12 + (inches ?? 0));
  } else {
    height_cm = num(t.cm);
  }
  const w = num(t.weight);
  return { height_cm, weight_kg: w === null ? null : toKg(w, pounds ? "lb" : "kg") };
}

export default function ProfileSettings() {
  const { profile, loaded, error: loadError, save } = useProfile();
  const prefs = usePrefs();
  const units: BodyUnits = {
    feetInches: prefs.height_unit === "ft_in",
    pounds: prefs.weight_unit === "lb",
  };
  const [justSaved, setJustSaved] = useState(false);
  const [resets, setResets] = useState(0);
  if (!loaded) return <p className="muted">Loading profile…</p>;
  // The form remounts (starting clean) whenever the saved profile changes or
  // changes are discarded.
  return (
    <Form
      key={`${JSON.stringify(profile)}-${JSON.stringify(units)}-${resets}`}
      initial={profile}
      units={units}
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
  units,
  loadError,
  justSaved,
  onEdit,
  onDiscard,
  save,
}: {
  initial: Profile;
  units: BodyUnits;
  loadError: string;
  justSaved: boolean;
  onEdit: () => void;
  onDiscard: () => void;
  save: (p: Profile) => Promise<void>;
}) {
  const [p, setP] = useState<Profile>(initial);

  // Arriving from Today's "Add your name" link (/profile#display-name): put
  // the cursor in the name box. Checked after the page has switched (client
  // navigation sets the #hash after the first render).
  useEffect(() => {
    const t = setTimeout(() => {
      if (window.location.hash !== "#display-name") return;
      const box = document.getElementById("display-name") as HTMLInputElement | null;
      box?.focus();
      box?.scrollIntoView({ block: "center" });
    }, 100);
    return () => clearTimeout(t);
  }, []);
  const [body, setBody] = useState<BodyText>(() => bodyText(initial, units));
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
    JSON.stringify({
      ...normalizeProfile(x),
      avoid: [...x.avoid].sort(),
      height_cm: 0,
      weight_kg: 0,
    });
  const dirty =
    settings(p) !== settings(initial) ||
    JSON.stringify(body) !== JSON.stringify(bodyText(initial, units));

  const toggleAvoid = (name: string) =>
    update({
      avoid: p.avoid.includes(name)
        ? p.avoid.filter((n) => n !== name)
        : [...p.avoid, name],
    });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Profile = { ...p, ...bodyValues(body, units) };
    const problem = validateProfile(next);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      // A new weight (as typed) is also logged as today's weigh-in, so the
      // Weight card and chart stay in step with the Profile.
      const weightChanged = body.weight.trim() !== bodyText(initial, units).weight;
      if (weightChanged && next.weight_kg !== null) await logProfileWeight(todayKey(), next.weight_kg);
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
              id="display-name"
              className="input"
              value={p.display_name ?? ""}
              maxLength={40}
              placeholder="Used in the Today greeting"
              onChange={(e) => update({ display_name: e.target.value })}
            />
          </label>
          <div className="field-row">
            {units.feetInches ? (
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
                <span className="muted small">
                  {units.pounds ? "lb" : "kg"}
                </span>
              </div>
            </label>
          </div>
          <p className="muted small">
            Units for height, weight, distance, and swimming are in{" "}
            <Link href="/settings" className="link-button">
              Settings
            </Link>
            .
          </p>
        </div>
      </Card>

      <Card title="Fitness profile">
        <div className="form">
          <p className="muted small">
            The workout generator starts with these settings.
          </p>
          <div className="field-row">
            <label className="field">
              <span>Strength experience</span>
              <select
                className="input"
                value={p.strength_level}
                onChange={(e) =>
                  update({ strength_level: e.target.value as SkillLevel })
                }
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
                onChange={(e) =>
                  update({ swim_level: e.target.value as SkillLevel })
                }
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
            <p className="muted small">
              Pre-selected in the generator&apos;s avoid list (e.g. for
              injuries).
            </p>
            <p className="group-title">Strength</p>
            <div className="avoid-grid">
              {strengthNames.map((n) => (
                <label key={n} className="check-label">
                  <input
                    type="checkbox"
                    checked={p.avoid.includes(n)}
                    onChange={() => toggleAvoid(n)}
                  />
                  {n}
                </label>
              ))}
            </div>
            <p className="group-title">Swim</p>
            <div className="avoid-grid">
              {SWIM_ELEMENTS.map((n) => (
                <label key={n} className="check-label">
                  <input
                    type="checkbox"
                    checked={p.avoid.includes(n)}
                    onChange={() => toggleAvoid(n)}
                  />
                  {n}
                </label>
              ))}
            </div>
          </details>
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
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={onDiscard}
          >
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
