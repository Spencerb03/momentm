"use client";
import LiveStrength from "./LiveStrength";
import {completed,validSet,type Lift} from "@/lib/liveStrength";
import SetEditor from "./SetEditor";
import { useFormDraft } from "./useFormDraft";
import { planLabel } from "@/lib/workouts";
import type { Entry } from "@/lib/drafts";
import type { WorkoutFields } from "@/lib/workoutDrafts";
import { Timer } from "./LiveWorkout";
import { elapsed } from "@/lib/workoutDrafts";
import styles from "./live.module.css";
// Log / edit form for one workout. Collects and checks input; the parent
// decides whether to create or update.

import { useState,useRef } from "react";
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
  title, resume, editId,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  onDelete,
}: {
  title: string; resume?:Entry; editId?:string;
  initial: WorkoutInput;
  submitLabel: string;
  onSubmit: (input: WorkoutInput, recordId:string) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => Promise<void>;
}) {
  const restored = (resume?.content?.fields as WorkoutFields|undefined)?.log;
  const [w, setW] = useState<WorkoutInput>(restored ? restored.w : initial);
  // Number fields are kept as text so they can be empty while typing.
  const [durationText, setDurationText] = useState(restored ? restored.durationText : String(initial.duration_minutes));
  const [distanceText, setDistanceText] = useState(restored ? restored.distanceText : initial.distance === null ? "" : String(initial.distance));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [lapsText, setLapsText] = useState(restored ? restored.lapsText : "");
  const [timer,setTimer]=useState(restored?.timer??null);
  const [expanded,setExpanded]=useState(false);
  const [lifts,setLifts]=useState<Lift[]>(restored?.lifts??[]);
  const review=useRef<HTMLDialogElement>(null);
  const [pendingEnd,setPendingEnd]=useState<typeof timer>(null);
  const strength=!!timer && w.activity==="strength";
  const unfinished=strength?lifts.flatMap(l=>l.rows.filter(r=>!r.done)):[];
  function applyTimer(next:NonNullable<typeof timer>){
    setTimer(next);
    if(next.end)setDurationText(String(Math.max(1,Math.round(elapsed(next,next.end)/60000))));
  }
  function resolveSets(all:boolean){
    setLifts(lifts.map(l=>({...l,rows:all?l.rows.map(r=>({...r,done:true})):l.rows.filter(r=>r.done)})).filter(l=>l.rows.length));
    if(pendingEnd)applyTimer(pendingEnd);
    setPendingEnd(null);
    review.current?.close();
  }
  const running=timer && !timer.end;
  const draft=useFormDraft("workout",planLabel(w),{initial,log:{w,durationText,distanceText,lapsText,timer,lifts}},resume,editId);
  // Swims: laps × pool length (Settings → General) fills in the distance.
  const poolLength = usePrefs().pool_length;

  const update = (changes: Partial<WorkoutInput>) => setW((cur) => ({ ...cur, ...changes }));
  const { profile } = useProfile();
  const units = activityInfo(w.activity).units;
  // Default unit from Settings → General (mi/km, pool yd/m).
  const defaultUnit = preferredUnit(w.activity, profile) ?? units[0] ?? null;
  const today = todayKey();

  function current(): WorkoutInput {
    return {
      ...w,
      ...(strength && lifts.length?{completed_sets:[...(w.completed_sets??[]),...completed(lifts)]}:{}),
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
    if (running || busy) return;
    if(unfinished.length){setPendingEnd(null);review.current?.showModal();return;}
    const input = current();
    const problem = validateWorkout(input, today);
    if (problem) return setError(problem);
    run(() => draft.finish(()=>onSubmit(input,draft.recordId)));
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
    <div data-live-workout={timer?"true":undefined} className={[expanded?styles.full:"",strength?styles.lifting:""].join(" ")}><section className="card">
      <div className="card-header">
        <h2>{strength?"Strength training":title}</h2>
      </div>

      <form className="form" onSubmit={handleSubmit}>
        {resume && <small className="muted">Draft restored</small>}
        {timer && <Timer timer={timer} expanded={expanded} expand={()=>setExpanded(v=>!v)} change={next=>{
          if(next.end && unfinished.length){setPendingEnd(next);review.current?.showModal();return;}
          applyTimer(next);
        }}/>}
        <SegmentedControl<Activity>
          name="activity"
          label="Activity"
          value={w.activity}
          onChange={(v) => {
            if(strength && lifts.length && v!=="strength"){
              setError("Remove your exercises before switching activity so no sets are lost.");return;
            }
            setError("");
            // Switching activity: pick that activity's default distance unit.
            update({ activity: v, distance_unit: preferredUnit(v, profile) ?? activityInfo(v).units[0] ?? null });
          }}
          options={ACTIVITIES.map((a) => ({ value: a.key, label: a.label }))}
        />

        {strength && <LiveStrength lifts={lifts} change={setLifts} date={w.workout_date}/>}
        <dialog ref={review} className="sync-sheet" onCancel={()=>setPendingEnd(null)}>
          <div className="stack" style={{padding:20}}>
            <h2>{unfinished.length} unfinished {unfinished.length===1?"set":"sets"}</h2>
            <button type="button" className="btn btn-primary" onClick={()=>resolveSets(false)}>Discard unfinished sets</button>
            <button type="button" className="btn" disabled={!unfinished.every(validSet)} onClick={()=>resolveSets(true)}>Mark all complete</button>
            {!unfinished.every(validSet) && <small>Enter valid reps and weights before marking all complete.</small>}
            <button type="button" className="btn" onClick={()=>{setPendingEnd(null);review.current?.close();}}>Back to workout</button>
          </div>
        </dialog>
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
          {!running && <label className="field">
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
          </label>}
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
                  type="text"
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

        {w.activity==="strength" && (!timer || !!w.completed_sets?.length) && <SetEditor rows={w.completed_sets??[]} change={completed_sets=>update({completed_sets})}/>}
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

        {draft.status && <small role="status">{draft.status}</small>}
        {error && (
          <p className="form-message" role="alert">
            {error}
          </p>
        )}

        <div className="card-actions">
          {!running && <button type="submit" className="btn btn-primary" disabled={busy || draft.disabled}>
            {busy ? "Saving…" : submitLabel}
          </button>}
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Close
          </button>
          {timer?.end && !onDelete && <ConfirmButton label="Delete workout" danger
            question="Delete this unfinished workout? The timer and all entered details will be lost."
            confirmLabel="Delete workout" disabled={busy || draft.disabled}
            onConfirm={()=>run(async()=>{await draft.discard();onCancel();})}/>}
          {onDelete && (
            <ConfirmButton
              className="push-right"
              label="Delete"
              danger
              disabled={busy}
              question="Permanently delete this workout? This can't be undone."
              confirmLabel="Delete"
              onConfirm={() => run(()=>draft.finish(onDelete))}
            />
          )}
        </div>
      </form>
    </section></div>
  );
}
