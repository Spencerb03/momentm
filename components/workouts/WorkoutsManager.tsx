"use client";
// Workouts page: log a workout and browse / edit / delete workout history.

import { useEffect, useState } from "react";
import Card from "@/components/Card";
import WorkoutForm from "./WorkoutForm";
import WorkoutGenerator from "./WorkoutGenerator";
import { createWorkout, deleteWorkout, listWorkouts, updateWorkout } from "@/lib/data/workouts";
import { formatDayLabel, todayKey } from "@/lib/dates";
import { RATING_LABELS, activityInfo, describeWorkout, emptyWorkout } from "@/lib/workouts";
import type { Workout } from "@/lib/types";

type Editing = null | "new" | "generate" | string; // string = id of the workout being edited

export default function WorkoutsManager() {
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Editing>(null);

  useEffect(() => {
    listWorkouts()
      .then(setWorkouts)
      .catch((err: Error) =>
        setError(
          err.message.includes("Could not find the table")
            ? "The workouts table doesn't exist yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload."
            : err.message,
        ),
      );
  }, []);

  // Keep the list newest-first after any change.
  const sortNewest = (list: Workout[]) =>
    [...list].sort(
      (a, b) => b.workout_date.localeCompare(a.workout_date) || b.created_at.localeCompare(a.created_at),
    );

  if (workouts === null && !error) return <p className="muted">Loading workouts…</p>;

  return (
    <div className="stack">
      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}

      {editing === "new" ? (
        <WorkoutForm
          title="Log a workout"
          initial={emptyWorkout(todayKey())}
          submitLabel="Save workout"
          onCancel={() => setEditing(null)}
          onSubmit={async (input) => {
            const saved = await createWorkout(input);
            setWorkouts((list) => sortNewest([...(list ?? []), saved]));
            setEditing(null);
          }}
        />
      ) : editing === "generate" ? (
        <WorkoutGenerator
          onClose={() => setEditing(null)}
          onLog={async (input) => {
            const saved = await createWorkout(input);
            setWorkouts((list) => sortNewest([...(list ?? []), saved]));
          }}
        />
      ) : (
        <div className="card-actions">
          <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
            + Log workout
          </button>
          <button type="button" className="btn" onClick={() => setEditing("generate")}>
            Generate a workout
          </button>
        </div>
      )}

      <section>
        <h2 className="group-title">History</h2>
        {workouts && workouts.length === 0 && (
          <Card>
            <p>No workouts logged yet.</p>
          </Card>
        )}
        <ul className="habit-list">
          {(workouts ?? []).map((w) =>
            editing === w.id ? (
              <li key={w.id}>
                <WorkoutForm
                  title="Edit workout"
                  initial={w}
                  submitLabel="Save changes"
                  onCancel={() => setEditing(null)}
                  onSubmit={async (input) => {
                    const saved = await updateWorkout(w.id, input);
                    setWorkouts((list) => sortNewest((list ?? []).map((x) => (x.id === w.id ? saved : x))));
                    setEditing(null);
                  }}
                  onDelete={async () => {
                    await deleteWorkout(w.id);
                    setWorkouts((list) => (list ?? []).filter((x) => x.id !== w.id));
                    setEditing(null);
                  }}
                />
              </li>
            ) : (
              <li key={w.id} className="habit-row">
                <div className="habit-summary">
                  <span className="habit-name">
                    {activityInfo(w.activity).label}
                    <span className="muted small"> · {formatDayLabel(w.workout_date)}</span>
                  </span>
                  <span className="muted small">{describeWorkout(w)}</span>
                  {(w.difficulty || w.enjoyment) && (
                    <span className="muted small">
                      {w.difficulty && `Difficulty: ${RATING_LABELS.difficulty[w.difficulty - 1]}`}
                      {w.difficulty && w.enjoyment && " · "}
                      {w.enjoyment && `Enjoyment: ${RATING_LABELS.enjoyment[w.enjoyment - 1]}`}
                    </span>
                  )}
                  {w.notes && <span className="small workout-notes">{w.notes}</span>}
                </div>
                <div className="row-actions">
                  <button type="button" className="btn btn-small" onClick={() => setEditing(w.id)}>
                    Edit
                  </button>
                </div>
              </li>
            ),
          )}
        </ul>
      </section>
    </div>
  );
}
