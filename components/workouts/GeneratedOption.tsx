"use client";
// One generated workout option. Shows the plan, and lets the user edit it
// before logging: title, duration, each line's numbers and text (swim totals
// recalculate as they type), adding/removing lines, and ratings.

import { useLayoutEffect, useState } from "react";
import { usePrefs } from "@/lib/prefsStore";
import { RATING_LABELS } from "@/lib/workouts";
import type { GeneratedWorkout } from "@/lib/generator";
import {
  MAX_LINE_TEXT,
  MAX_TITLE,
  draftDistance,
  emptyLine,
  fromDraft,
  sectionDistance,
  toDraft,
  validateDraft,
  type EditLine,
  type WorkoutDraft,
} from "@/lib/workoutEdit";

export type Ratings = { difficulty: number | null; enjoyment: number | null };

export type OptionState={current:GeneratedWorkout;ratings:Ratings;draft:WorkoutDraft|null};
export default function GeneratedOption({
  saved, persist,
  workout,
  prefix,
  logged,
  busy,
  onLog,
  onEditedChange,
}: {
  saved?:OptionState; persist:(state:OptionState)=>void;
  workout: GeneratedWorkout;
  prefix: string; // "Option 1: " when there are several
  logged: boolean;
  busy: boolean;
  onLog: (w: GeneratedWorkout, ratings: Ratings) => void;
  onEditedChange: (edited: boolean) => void;
}) {
  const defaultDifficulty = usePrefs().default_difficulty;
  const [current, setCurrent] = useState(saved?.current??workout); // includes saved edits
  const [ratings, setRatings] = useState<Ratings>(saved?.ratings??{ difficulty: null, enjoyment: null });
  const [draft, setDraft] = useState<WorkoutDraft | null>(saved?.draft??null); // null = not editing
  const [error, setError] = useState("");

  useLayoutEffect(()=>{
    if(saved?.current===current && saved.ratings===ratings && saved.draft===draft) return;
    persist({current,ratings,draft});
  },[current,ratings,draft,persist,saved]);
  const edited = JSON.stringify(current) !== JSON.stringify(workout) || ratings.difficulty !== null || ratings.enjoyment !== null;

  function startEdit() {
    setDraft({ ...toDraft(current, ratings.difficulty ?? defaultDifficulty), enjoyment: ratings.enjoyment });
    setError("");
    onEditedChange(true);
  }

  /** Checks the draft; returns the edited workout or null (and shows why). */
  function finish(): { w: GeneratedWorkout; r: Ratings } | null {
    if (!draft) return null;
    const problem = validateDraft(draft);
    if (problem) {
      setError(problem);
      return null;
    }
    const result = { w: fromDraft(draft), r: { difficulty: draft.difficulty, enjoyment: draft.enjoyment } };
    setCurrent(result.w);
    setRatings(result.r);
    setDraft(null);
    setError("");
    return result;
  }

  function discard() {
    setDraft(null);
    setError("");
    onEditedChange(edited);
  }

  function logDraft() {
    const result = finish();
    if (result) onLog(result.w, result.r);
  }

  const set = (changes: Partial<WorkoutDraft>) => setDraft((d) => (d ? { ...d, ...changes } : d));

  function changeLines(si: number, change: (lines: EditLine[]) => EditLine[]) {
    setDraft((d) =>
      d ? { ...d, sections: d.sections.map((s, i) => (i === si ? { ...s, lines: change(s.lines) } : s)) } : d,
    );
  }

  const updateLine = (si: number, li: number, changes: Partial<EditLine>) =>
    changeLines(si, (lines) => lines.map((l, i) => (i === li ? ({ ...l, ...changes } as EditLine) : l)));

  if (!draft) {
    return (
      <div className="generated">
        <div className="card-header">
          <h3>
            {prefix}
            {current.title}
            {edited && <span className="badge generated-badge">Edited</span>}
          </h3>
          <span className="muted small">
            {current.duration} min{current.totalDistance ? ` · ${current.totalDistance} ${current.unit}` : ""}
          </span>
        </div>
        {current.sections.map((s) => (
          <div key={s.name} className="generated-section">
            <strong className="small">{s.name}</strong>
            <ul>
              {s.items.map((item, j) => (
                <li key={j}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
        {(ratings.difficulty || ratings.enjoyment) && (
          <p className="muted small generated-ratings">
            {ratings.difficulty && `Difficulty: ${RATING_LABELS.difficulty[ratings.difficulty - 1]}`}
            {ratings.difficulty && ratings.enjoyment && " · "}
            {ratings.enjoyment && `Enjoyment: ${RATING_LABELS.enjoyment[ratings.enjoyment - 1]}`}
          </p>
        )}
        <div className="card-actions">
          {logged ? (
            <span className="logged-note">✓ Logged to today&apos;s history</span>
          ) : (
            <>
              <button type="button" className="btn btn-small btn-primary" disabled={busy} onClick={() => onLog(current, ratings)}>
                Log this workout
              </button>
              <button type="button" className="btn btn-small" disabled={busy} onClick={startEdit}>
                Edit before logging
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const unit = draft.unit ?? "";
  const label = (section: string, li: number, field: string) => `${section} line ${li + 1} ${field}`;

  const ratingSelect = (field: "difficulty" | "enjoyment", text: string) => (
    <label className="field">
      <span>{text}</span>
      <select
        className="input"
        value={draft[field] ?? ""}
        onChange={(e) => set({ [field]: e.target.value === "" ? null : Number(e.target.value) })}
      >
        <option value="">Not rated</option>
        {RATING_LABELS[field].map((t, i) => (
          <option key={t} value={i + 1}>
            {i + 1} – {t}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="generated editing">
      <div className="card-header">
        <h3>
          {prefix}Editing
        </h3>
        {draft.type === "swim" && (
          <span className="small generated-total" aria-live="polite">
            Total: {draftDistance(draft)} {unit}
          </span>
        )}
      </div>

      <div className="field-row">
        <label className="field grow">
          <span>Title</span>
          <input
            className="input"
            maxLength={MAX_TITLE}
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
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
            value={draft.duration}
            onChange={(e) => set({ duration: e.target.value })}
          />
        </label>
      </div>

      {draft.sections.map((s, si) => (
        <fieldset key={si} className="edit-section">
          <legend className="small">
            <strong>{s.base}</strong>
            {draft.type === "swim" ? (
              <span className="muted"> · {sectionDistance(s)} {unit}</span>
            ) : (
              s.detail && <span className="muted"> · {s.detail}</span>
            )}
          </legend>

          {s.lines.map((line, li) => (
            <div key={li} className="edit-line">
              {line.kind === "swim" && (
                <>
                  <input
                    className="input edit-num"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99}
                    aria-label={label(s.base, li, "reps")}
                    value={line.reps}
                    onChange={(e) => updateLine(si, li, { reps: e.target.value })}
                  />
                  <span className="muted small">×</span>
                  <input
                    className="input edit-num wide"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={5000}
                    step={25}
                    aria-label={label(s.base, li, `distance (${unit})`)}
                    value={line.dist}
                    onChange={(e) => updateLine(si, li, { dist: e.target.value })}
                  />
                  <span className="muted small">{unit}</span>
                  <input
                    className="input edit-text"
                    maxLength={MAX_LINE_TEXT}
                    placeholder="e.g. easy freestyle"
                    aria-label={label(s.base, li, "description")}
                    value={line.text}
                    onChange={(e) => updateLine(si, li, { text: e.target.value })}
                  />
                </>
              )}
              {line.kind === "lift" && (
                <>
                  <input
                    className="input edit-text"
                    maxLength={MAX_LINE_TEXT}
                    placeholder="Exercise"
                    aria-label={label(s.base, li, "exercise")}
                    value={line.name}
                    onChange={(e) => updateLine(si, li, { name: e.target.value })}
                  />
                  <input
                    className="input edit-num"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={20}
                    aria-label={label(s.base, li, "sets")}
                    value={line.sets}
                    onChange={(e) => updateLine(si, li, { sets: e.target.value })}
                  />
                  <span className="muted small">×</span>
                  <input
                    className="input edit-num wide"
                    maxLength={20}
                    placeholder="8–12"
                    aria-label={label(s.base, li, "reps or time")}
                    value={line.reps}
                    onChange={(e) => updateLine(si, li, { reps: e.target.value })}
                  />
                </>
              )}
              {line.kind === "note" && (
                <input
                  className="input edit-text"
                  maxLength={MAX_LINE_TEXT}
                  aria-label={label(s.base, li, "text")}
                  value={line.text}
                  onChange={(e) => updateLine(si, li, { text: e.target.value })}
                />
              )}
              <button
                type="button"
                className="btn btn-icon btn-small"
                aria-label={`Remove ${s.base} line ${li + 1}`}
                title="Remove line"
                onClick={() => changeLines(si, (lines) => lines.filter((_, i) => i !== li))}
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            className="link-button small"
            onClick={() => changeLines(si, (lines) => [...lines, emptyLine(s.lineKind)])}
          >
            + Add line
          </button>
        </fieldset>
      ))}

      <div className="field-row">
        {ratingSelect("difficulty", "Difficulty")}
        {ratingSelect("enjoyment", "Enjoyment")}
      </div>

      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}

      <div className="card-actions">
        <button type="button" className="btn btn-small btn-primary" disabled={busy} onClick={logDraft}>
          Log this workout
        </button>
        <button type="button" className="btn btn-small" onClick={() => finish()}>
          Done editing
        </button>
        <button type="button" className="btn btn-small" onClick={discard}>
          Cancel
        </button>
      </div>
    </div>
  );
}
