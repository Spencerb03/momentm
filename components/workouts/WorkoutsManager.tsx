"use client";
// Workouts page: log a workout and browse / edit / delete workout history.

import { useEffect, useState } from "react";
import Card from "@/components/Card";
import WorkoutForm from "./WorkoutForm";
import WorkoutGenerator from "./WorkoutGenerator";
import { createWorkout, deleteWorkout, listWorkouts, setFavorite, updateWorkout } from "@/lib/data/workouts";
import { formatDayLabel, todayKey } from "@/lib/dates";
import { RATING_LABELS, activityInfo, copyWorkout, describeWorkout, emptyWorkout } from "@/lib/workouts";
import type { Workout } from "@/lib/types";

// "new" = log form, "generate" = generator, "again" = log a favorite again,
// any other string = id of the workout being edited.
type Editing = null | "new" | "generate" | "again" | string;

export default function WorkoutsManager() {
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Editing>(null);
  const [againFrom, setAgainFrom] = useState<Workout | null>(null);
  const [starring, setStarring] = useState<string | null>(null);

  async function toggleFavorite(w: Workout) {
    setStarring(w.id);
    setError("");
    try {
      const saved = await setFavorite(w.id, !w.favorite);
      setWorkouts((list) => (list ?? []).map((x) => (x.id === w.id ? saved : x)));
    } catch (err) {
      setError(
        (err as Error).message.includes("favorite")
          ? "Favorites need a database update. Run supabase/schema.sql in the Supabase SQL Editor, then reload."
          : (err as Error).message,
      );
    } finally {
      setStarring(null);
    }
  }

  const logAgain = (w: Workout) => {
    setAgainFrom(w);
    setEditing("again");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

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

  // Favorites: one entry per starred workout, newest first.
  const favorites = (workouts ?? []).filter((w) => w.favorite);

  const star = (w: Workout) => (
    <button
      type="button"
      className={w.favorite ? "btn btn-small star-button on" : "btn btn-small star-button"}
      aria-pressed={w.favorite}
      aria-label={w.favorite ? "Remove from favorites" : "Add to favorites"}
      title={w.favorite ? "Remove from favorites" : "Add to favorites"}
      disabled={starring === w.id}
      onClick={() => toggleFavorite(w)}
    >
      {w.favorite ? "★" : "☆"}
    </button>
  );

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
      ) : editing === "again" && againFrom ? (
        <WorkoutForm
          key={againFrom.id}
          title={`Log again: ${activityInfo(againFrom.activity).label}`}
          initial={copyWorkout(againFrom, todayKey())}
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
        <h2 className="group-title">Favorites</h2>
        {favorites.length === 0 ? (
          <p className="muted small">Star (☆) a workout in your history to save it here.</p>
        ) : (
          <ul className="habit-list">
            {favorites.map((w) => (
              <li key={w.id} className="habit-row">
                <div className="habit-summary">
                  <span className="habit-name">{activityInfo(w.activity).label}</span>
                  <span className="muted small">{describeWorkout(w)}</span>
                  {w.notes && <span className="small workout-notes">{w.notes}</span>}
                </div>
                <div className="row-actions">
                  <button type="button" className="btn btn-small btn-primary" onClick={() => logAgain(w)}>
                    Log again
                  </button>
                  {star(w)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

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
                  {star(w)}
                </div>
              </li>
            ),
          )}
        </ul>
      </section>
    </div>
  );
}
