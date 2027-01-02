"use client";
// Workouts page: log a workout and browse / edit / delete workout history.

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import {useDrafts} from "@/components/drafts/Drafts";
import {ActiveBanner,useStartWorkout} from "./LiveWorkout";
import Link from "next/link";
import {activeId,draftUrl} from "@/lib/workoutDrafts";
import Card from "@/components/Card";
import WorkoutForm from "./WorkoutForm";
import WorkoutGenerator from "./WorkoutGenerator";
import WeeklySchedule from "./WeeklySchedule";
import { createWorkout, deleteWorkout, listWorkouts, setFavorite, updateWorkout } from "@/lib/data/workouts";
import { formatDayLabel, todayKey } from "@/lib/dates";
import { RATING_LABELS, activityInfo, copyWorkout, describeWorkout, emptyWorkout } from "@/lib/workouts";
import { cachedPrefs } from "@/lib/prefsStore";
import type { PlannedWorkout, Workout, WorkoutInput } from "@/lib/types";

// "new" = log form, "generate" = generator, "again" = log a favorite again,
// any other string = id of the workout being edited.
type Editing = null | "new" | "generate" | "again" | string;

const ExerciseLibrary=dynamic(()=>import("./ExerciseLibrary"),{ssr:false});
export default function WorkoutsManager() {
  const [library,setLibrary]=useState(false);
  const {entries}=useDrafts();
  const {active,ready,start}=useStartWorkout();
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Editing>(() => (prefillFromUrl() ? "again" : null));
  // Pre-filled log form (Log again from a favorite, or Log it from the schedule).
  const [prefill, setPrefill] = useState<{ key: string; title: string; input: WorkoutInput } | null>(() =>
    prefillFromUrl(),
  );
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

  const openPrefill = (key: string, title: string, input: WorkoutInput) => {
    setPrefill({ key, title, input });
    setEditing("again");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const logAgain = (w: Workout) =>
    openPrefill(w.id, `Log again: ${activityInfo(w.activity).label}`, copyWorkout(w, todayKey()));
  const logPlanned = (plan: PlannedWorkout, date: string) =>
    openPrefill(`${plan.id}-${date}`, `Log planned ${activityInfo(plan.activity).label}`, {...plannedInput(plan.activity, plan.duration_minutes, plan.note, date, plan.setting),distance:plan.distance??null,distance_unit:plan.distance_unit??null});

  // Clear ?log=… from the address bar so a reload doesn't reopen the form.
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
  }, []);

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
      <ActiveBanner/>
      <WorkoutDraftLinks/>
      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}

      {editing === "new" ? (
        <WorkoutForm
          title="Log a workout"
          initial={emptyWorkout(todayKey(), workoutDefaults())}
          submitLabel="Save workout"
          onCancel={() => setEditing(null)}
          onSubmit={async (input,id) => {
            const saved = await createWorkout(input,id);
            setWorkouts((list) => sortNewest([...(list ?? []), saved]));
            setEditing(null);
          }}
        />
      ) : editing === "again" && prefill ? (
        <WorkoutForm
          key={prefill.key}
          title={prefill.title}
          initial={prefill.input}
          submitLabel="Save workout"
          onCancel={() => {
            setEditing(null);
            setPrefill(null);
          }}
          onSubmit={async (input,id) => {
            const saved = await createWorkout(input,id);
            setWorkouts((list) => sortNewest([...(list ?? []), saved]));
            setEditing(null);
            setPrefill(null);
          }}
        />
      ) : editing === "generate" ? (
        <WorkoutGenerator resume={entries.find(e=>e.id==="workout:generated" && e.content)}
          onClose={() => setEditing(null)}
          onLog={async (input) => {
            const saved = await createWorkout(input);
            setWorkouts((list) => sortNewest([...(list ?? []), saved]));
          }}
        />
      ) : (
        <div className="card-actions">
          {!active && <button className="btn btn-primary" disabled={!ready} onClick={()=>{
            try {start();} catch(err){setError((err as Error).message);}
          }}>Start workout</button>}
          {!active && <button type="button" className="btn" disabled={!ready} onClick={()=>{
            try {start({...emptyWorkout(todayKey(),workoutDefaults()),activity:"strength"});} catch(err){setError((err as Error).message);}
          }}>Start strength</button>}
          <button type="button" className="btn" onClick={()=>setLibrary(true)}>Exercise library</button>
          {library && <ExerciseLibrary workouts={workouts??[]} date={todayKey()} close={()=>setLibrary(false)} starting
            add={active||!ready?undefined:items=>{
              try{start({...emptyWorkout(todayKey(),workoutDefaults()),activity:"strength"},null,undefined,items);}
              catch(err){setError((err as Error).message);}
            }}/>}
          <button type="button" className="btn" onClick={() => setEditing("new")}>
            Log past workout
          </button>
          <button type="button" className="btn" onClick={() => setEditing("generate")}>
            Generate a workout
          </button>
        </div>
      )}

      <WeeklySchedule workouts={workouts ?? []} onLog={logPlanned} />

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
                  editId={w.id} resume={entries.find(e=>e.id==="workout:"+w.id && e.content)}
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

/** Log form values for a planned workout on `date`. */
/** New workouts start at the duration/intensity chosen in Settings → General. */
function workoutDefaults() {
  const p = cachedPrefs();
  return { duration: p.default_duration, difficulty: p.default_difficulty };
}

function plannedInput(
  activity: Workout["activity"],
  duration: number | null,
  note: string | null,
  date: string,
  setting: Workout["setting"] = null,
): WorkoutInput {
  const defaults = workoutDefaults();
  return { ...emptyWorkout(date, defaults), activity, setting, duration_minutes: duration ?? defaults.duration, notes: note };
}

/** Today's "Log it" links here as /workouts?log=run&date=…&duration=…&note=… */
function prefillFromUrl(): { key: string; title: string; input: WorkoutInput } | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  const activity = q.get("log");
  const date = q.get("date");
  if (!activity || !date || !activityInfo(activity as Workout["activity"]) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const duration = Number(q.get("duration"));
  return {
    key: "url",
    title: `Log planned ${activityInfo(activity as Workout["activity"]).label}`,
    input: plannedInput(activity as Workout["activity"], duration > 0 ? duration : null, q.get("note"), date,
      q.get("setting") === "outdoor" ? "outdoor" : q.get("setting") === "indoor" ? "indoor" : null),
  };
}

export function WorkoutDraftLinks(){
  const {entries}=useDrafts();
  const list=entries.filter(e=>e.id!==activeId && e.content && ["plan","workout"].includes(e.content.category));
  if(!list.length) return null;
  return <details className="card"><summary>Unfinished workouts and plans ({list.length})</summary>
    {list.map(e=><p key={e.id}><Link className="link-button" href={e.conflict?"/drafts":draftUrl(e.id)}>
      Resume {e.content?.title} · {new Date(e.content!.updated).toLocaleString()}
    </Link></p>)}
  </details>;
}
