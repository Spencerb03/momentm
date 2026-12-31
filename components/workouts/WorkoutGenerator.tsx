"use client";
// Workout generator panel: choose settings, get 1–3 template-based options,
// optionally edit one, and log it (it's saved like any other workout, plan in
// the notes). Generate again asks first if an option was edited (a setting).

import type {Entry} from "@/lib/drafts";
import type {OptionState} from "./GeneratedOption";
import {useFormDraft} from "./useFormDraft";
import { useState } from "react";
import SegmentedControl from "@/components/ui/SegmentedControl";
import ConfirmButton from "@/components/ui/ConfirmButton";
import GeneratedOption, { type Ratings } from "./GeneratedOption";
import { usePrefs } from "@/lib/prefsStore";
import { todayKey } from "@/lib/dates";
import {
  DURATIONS,
  SWIM_ELEMENTS,
  avoidableExercises,
  generateOptions,
  workoutToText,
  type Equipment,
  type GenType,
  type GeneratedWorkout,
  type GeneratorInput,
  type Level,
  type StrengthFocus,
  type SwimFocus,
} from "@/lib/generator";
import { useProfile } from "@/components/ProfileProvider";
import type { Profile, WorkoutInput } from "@/lib/types";

// Starting settings come from the fitness profile (Profile page).
const startFrom = (p: Profile): GeneratorInput => ({
  type: "strength",
  duration: 45,
  level: p.strength_level,
  strengthFocus: "full",
  swimFocus: "endurance",
  equipment: p.equipment,
  poolUnit: p.pool_unit,
  avoid: [...p.avoid],
});

export default function WorkoutGenerator({
  onLog,
  onClose,resume,
}: {
  onLog: (input: WorkoutInput) => Promise<void>;
  onClose: () => void; resume?:Entry;
}) {
  const { profile } = useProfile();
  const saved=resume?.content?.fields.generator as undefined | {
    input:GeneratorInput;count:string;options:GeneratedWorkout[];logged:number[];edited:number[];
    generatedWith:string;custom:Record<number,OptionState>;
  };
  const [custom,setCustom]=useState<Record<number,OptionState>>(saved?.custom??{});
  const [input, setInput] = useState<GeneratorInput>(() => saved?.input??startFrom(profile));
  const [count, setCount] = useState(saved?.count??"1");
  const [options, setOptions] = useState<GeneratedWorkout[]>(saved?.options??[]);
  const [round, setRound] = useState(0); // new options get fresh edit state
  const [logged, setLogged] = useState<number[]>(saved?.logged??[]);
  const [edited, setEdited] = useState<number[]>(saved?.edited??[]);
  const askFirst = usePrefs().confirm_regenerate;
  const [generatedWith, setGeneratedWith] = useState(saved?.generatedWith??""); // settings behind the shown options
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const generated=useFormDraft("workout","Generated workouts",
    {generator:{input,count,options,logged,edited,generatedWith,custom}},resume,"generated",
    !options.length || options.every((_,i)=>logged.includes(i)));
  const update = (changes: Partial<GeneratorInput>) => setInput((cur) => ({ ...cur, ...changes }));

  const avoidable =
    input.type === "swim" ? SWIM_ELEMENTS : avoidableExercises(input.strengthFocus, input.equipment);
  // Only count avoid choices that apply to the current settings.
  const activeAvoid = input.avoid.filter((name) => avoidable.includes(name));

  function toggleAvoid(name: string) {
    update({
      avoid: input.avoid.includes(name) ? input.avoid.filter((n) => n !== name) : [...input.avoid, name],
    });
  }

  // Everything that changes what Generate makes (the avoid list only counts
  // the choices that apply to the current type/focus/equipment).
  const settingsKey = JSON.stringify({ ...input, avoid: [...activeAvoid].sort(), count });
  const outdated = options.length > 0 && generatedWith !== settingsKey;

  function generate() {
    setCustom({});
    setOptions(generateOptions({ ...input, avoid: activeAvoid }, Number(count)));
    setGeneratedWith(settingsKey);
    setRound((r) => r + 1);
    setLogged([]);
    setEdited([]);
    setError("");
  }

  // Unlogged options with changes that Generate again would throw away.
  const unsavedEdits = edited.some((i) => !logged.includes(i));

  function markEdited(index: number, isEdited: boolean) {
    setEdited((cur) => (isEdited ? [...new Set([...cur, index])] : cur.filter((i) => i !== index)));
  }

  async function log(w: GeneratedWorkout, ratings: Ratings, index: number) {
    setBusy(true);
    setError("");
    try {
      await onLog({
        workout_date: todayKey(),
        activity: w.type === "swim" ? "swim" : "strength",
        duration_minutes: w.duration,
        distance: w.totalDistance ?? null,
        distance_unit: w.unit ?? null,
        setting: null,
        difficulty: ratings.difficulty,
        enjoyment: ratings.enjoyment,
        notes: workoutToText(w),
      });
      setLogged((cur) => [...cur, index]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2>Generate a workout</h2>
        <button type="button" className="btn btn-small" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="form">
        {generated.status && <small>{generated.status}</small>}
        <SegmentedControl<GenType>
          name="gen-type"
          label="Type"
          value={input.type}
          onChange={(v) => update({ type: v, level: v === "swim" ? profile.swim_level : profile.strength_level })}
          options={[
            { value: "strength", label: "Strength" },
            { value: "swim", label: "Swim" },
          ]}
        />

        <div className="field-row">
          <label className="field">
            <span>Duration</span>
            <select className="input" value={input.duration} onChange={(e) => update({ duration: Number(e.target.value) })}>
              {DURATIONS.map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Focus</span>
            {input.type === "strength" ? (
              <select
                className="input"
                value={input.strengthFocus}
                onChange={(e) => update({ strengthFocus: e.target.value as StrengthFocus })}
              >
                <option value="full">Full body</option>
                <option value="upper">Upper body</option>
                <option value="lower">Lower body</option>
                <option value="core">Core</option>
              </select>
            ) : (
              <select
                className="input"
                value={input.swimFocus}
                onChange={(e) => update({ swimFocus: e.target.value as SwimFocus })}
              >
                <option value="endurance">Endurance</option>
                <option value="speed">Speed</option>
                <option value="technique">Technique</option>
                <option value="mixed">Mixed</option>
              </select>
            )}
          </label>
        </div>

        <div className="field-row">
          <label className="field">
            <span>Experience</span>
            <select className="input" value={input.level} onChange={(e) => update({ level: e.target.value as Level })}>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </label>
          {input.type === "strength" ? (
            <label className="field">
              <span>Equipment</span>
              <select
                className="input"
                value={input.equipment}
                onChange={(e) => update({ equipment: e.target.value as Equipment })}
              >
                <option value="bodyweight">Bodyweight only</option>
                <option value="dumbbells">Dumbbells</option>
                <option value="gym">Full gym</option>
              </select>
            </label>
          ) : (
            <label className="field">
              <span>Pool</span>
              <select
                className="input"
                value={input.poolUnit}
                onChange={(e) => update({ poolUnit: e.target.value as "yd" | "m" })}
              >
                <option value="yd">Yards</option>
                <option value="m">Meters</option>
              </select>
            </label>
          )}
          <label className="field">
            <span>Options</span>
            <select className="input" value={count} onChange={(e) => setCount(e.target.value)}>
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
            </select>
          </label>
        </div>

        <details className="avoid-picker">
          <summary>
            {input.type === "swim" ? "Leave out" : "Exercises to avoid"}
            {activeAvoid.length > 0 && ` (${activeAvoid.length} selected)`}
          </summary>
          <div className="avoid-grid">
            {avoidable.map((name) => (
              <label key={name} className="check-label">
                <input type="checkbox" checked={input.avoid.includes(name)} onChange={() => toggleAvoid(name)} />
                {name}
              </label>
            ))}
          </div>
        </details>

        <div>
          {unsavedEdits && askFirst ? (
            <ConfirmButton
              label="Generate again"
              question="Replace your edited workout? Your changes will be lost."
              confirmLabel="Replace"
              onConfirm={generate}
            />
          ) : (
            <button type="button" className="btn btn-primary" onClick={generate}>
              {options.length ? "Generate again" : "Generate"}
            </button>
          )}
        </div>

        {error && (
          <p className="form-message" role="alert">
            {error}
          </p>
        )}

        {outdated && (
          <p className="generator-outdated small" role="status">
            You changed the settings. Click <strong>Generate again</strong> above to get a workout that matches them.
          </p>
        )}

        {options.length > 0 && options.length < Number(count) && !outdated && (
          <p className="muted small">
            Only {options.length} different workout{options.length === 1 ? "" : "s"} fit these settings. Try
            avoiding fewer exercises or another focus for more variety.
          </p>
        )}

        <div className={outdated ? "generated-list outdated" : "generated-list"}>
        {options.map((w, i) => (
          <GeneratedOption
            key={`${round}-${i}`}
            saved={custom[i]}
            persist={state=>setCustom(cur=>({...cur,[i]:state}))}
            workout={w}
            prefix={options.length > 1 ? `Option ${i + 1}: ` : ""}
            logged={logged.includes(i)}
            busy={busy}
            onLog={(edited, ratings) => log(edited, ratings, i)}
            onEditedChange={(isEdited) => markEdited(i, isEdited)}
          />
        ))}
        </div>
      </div>
    </section>
  );
}
