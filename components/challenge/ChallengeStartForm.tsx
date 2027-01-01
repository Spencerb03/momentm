"use client";
// Start a challenge: pick a preset (or Custom), adjust the settings and the
// daily checklist, and optionally link checklist items to daily habits.

import type {Entry} from "@/lib/drafts";
import {useFormDraft} from "../workouts/useFormDraft";
import Link from "next/link";
import { usePrefs } from "@/lib/prefsStore";
import { waterHabit } from "@/lib/water";
import { useState } from "react";
import SegmentedControl from "@/components/ui/SegmentedControl";
import {
  PRESETS,
  suggestHabit,
  suggestTarget,
  validateChallenge,
  type Preset,
  type PresetRequirement,
} from "@/lib/challenges";
import { todayKey } from "@/lib/dates";
import type { ChallengeMode, Habit } from "@/lib/types";
import type { NewChallenge, NewRequirement } from "@/lib/data/challenges";

// target is kept as typed text; `source` remembers the preset item for goal suggestions.
type Row = { key: number; label: string; habit_id: string | null; target: string; source?: PresetRequirement };


export default function ChallengeStartForm({
  resume,planning,
  habits,
  onStart,
  onCancel,
}: {
  resume?:Entry;planning:boolean;
  habits: Habit[];
  onStart: (challenge: NewChallenge, requirements: NewRequirement[],recordId:string) => Promise<void>;
  onCancel: () => void;
}) {
  const saved=resume?.content?.fields as {preset:string;name:string;length:string;mode:ChallengeMode;cheat:string;start:string;rows:Row[]}|undefined;
  const [preset,setPreset]=useState<Preset|null>(PRESETS.find(p=>p.key===saved?.preset)??null);
  const [name,setName]=useState(saved?.name??"");
  const [length,setLength]=useState(saved?.length??"");
  const [mode,setMode]=useState<ChallengeMode>(saved?.mode??"flexible");
  const [cheat,setCheat]=useState(saved?.cheat??"0");
  const [start,setStart]=useState(()=>saved?.start??todayKey());
  const [rows,setRows]=useState<Row[]>(saved?.rows??[]);
  const draft=useFormDraft("challenge",name.trim()||"Untitled challenge",
    {preset:preset?.key,name,length,mode,cheat,start,rows},resume);
  const [pending,setPending]=useState<Preset>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Only daily habits can be linked: challenge requirements are daily.
  const linkable = habits.filter((h) => !h.archived_at && h.frequency === "daily");

  const water = waterHabit(linkable,usePrefs().water?.habitId);
  function choose(p: Preset) {
    setPreset(p);
    setName(p.key === "custom" ? "" : p.name);
    setLength(String(p.length_days));
    setMode(p.mode);
    setCheat(String(p.cheat_days_allowed));
    setRows(
      p.requirements.map((r,i) => {
        const habit_id = r.category === "hydration" && water ? water.id : suggestHabit(r, linkable);
        const target = suggestTarget(r, linkable.find((h) => h.id === habit_id));
        return { key: i+1, label: r.label, habit_id, target: target === null ? "" : String(target), source: r };
      }),
    );
    setError("");
  }

  const updateRow = (key: number, change: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));

  const habitOf = (r: Row) => linkable.find((h) => h.id === r.habit_id);

  function link(r: Row, habitId: string | null) {
    const target = suggestTarget(r.source, linkable.find((h) => h.id === habitId));
    updateRow(r.key, { habit_id: habitId, target: target === null ? "" : String(target) });
  }

  // Linked amount habits carry a challenge goal; everything else has none.
  const toRequirement = (r: Row): NewRequirement => ({
    label: r.label,
    habit_id: r.habit_id,
    target: habitOf(r)?.tracking_type === "numeric" ? (r.target.trim() === "" ? NaN : Number(r.target)) : null,
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if(planning || busy || pending || draft.disabled) return;
    if(rows.some(r=>r.habit_id && !habitOf(r))) return setError("Relink or unlink unavailable habits before starting.");
    const challenge: NewChallenge = {
      name: name.trim(),
      length_days: Number(length),
      mode,
      cheat_days_allowed: mode === "flexible" ? Number(cheat) : 0,
      start_date: start,
    };
    const requirements = rows.map(toRequirement);
    const problem = validateChallenge(challenge, requirements);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      await draft.finish(()=>onStart(challenge, requirements,draft.recordId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start the challenge.");
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      {draft.status && <small role="status">{draft.status}</small>}
      {planning && <p className="small muted">Plan ahead here. You can start this challenge when your active challenge ends.</p>}
      <div className="preset-grid" role="radiogroup" aria-label="Challenge type">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            role="radio"
            aria-checked={preset?.key === p.key}
            className={preset?.key === p.key ? "preset-option selected" : "preset-option"}
            onClick={() => {if(!preset) choose(p); else setPending(p.key===preset.key?undefined:p);}}
          >
            <strong>{p.name}</strong>
            <span className="muted small">{p.description}</span>
          </button>
        ))}
      </div>

      {pending && <div className="row-actions">
        <small>Replace this draft’s settings and checklist with {pending.name}?</small>
        <button type="button" className="btn btn-small" onClick={()=>{choose(pending);setPending(undefined);}}>Replace</button>
        <button type="button" className="btn btn-small" onClick={()=>setPending(undefined)}>Keep draft</button>
      </div>}
      {!preset && (
        <div className="card-actions">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      )}

      {preset && (
        <form className="form" onSubmit={submit} noValidate>
          <label className="field">
            <span>Name</span>
            <input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </label>

          <div className="field-row">
            <label className="field">
              <span>Length (days)</span>
              <input
                className="input"
                type="number"
                min={1}
                max={365}
                value={length}
                onChange={(e) => setLength(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Start date</span>
              <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
          </div>

          {start && start<todayKey() && <div className="row-actions">
            <small>This start date has passed. Keep it or move it to today.</small>
            <button type="button" className="btn btn-small" onClick={()=>setStart(todayKey())}>Use today</button>
          </div>}

          <SegmentedControl<ChallengeMode>
            name="mode"
            label="Mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: "flexible", label: "Flexible" },
              { value: "hardcore", label: "Hardcore" },
            ]}
          />
          <p className="muted small">
            {mode === "hardcore"
              ? "Hardcore: miss a day and you restart at Day 1. No cheat days."
              : "Flexible: missed days are counted, not punished. Cheat days excuse a whole day."}
          </p>

          {mode === "flexible" && (
            <label className="field">
              <span>Cheat days allowed</span>
              <input
                className="input"
                type="number"
                min={0}
                value={cheat}
                onChange={(e) => setCheat(e.target.value)}
              />
            </label>
          )}

          <fieldset className="field">
            <legend>Daily requirements</legend>
            <p className="muted small">
              Link an item to a daily habit and they complete together: logging either one counts for both.
              For amount habits, the challenge goal replaces the habit&apos;s own goal while the challenge runs.
            </p>
            <ul className="req-list">
              {rows.map((r, i) => (
                <li key={r.key} className="req-row">
                  <input
                    className="input"
                    aria-label={`Requirement ${i + 1}`}
                    placeholder="e.g. Read 10 pages"
                    value={r.label}
                    maxLength={80}
                    onChange={(e) => updateRow(r.key, { label: e.target.value })}
                  />
                  <select
                    className="input"
                    aria-label={`Linked habit for requirement ${i + 1}`}
                    value={r.habit_id ?? ""}
                    onChange={(e) => link(r, e.target.value || null)}
                  >
                    <option value="">Not linked</option>
                    {r.habit_id && !habitOf(r) && <option value={r.habit_id} disabled>Unavailable · choose another habit</option>}
                    {linkable.map((h) => (
                      <option key={h.id} value={h.id}>
                        Linked: {h.name}{water?.id===h.id ? " · Water tracker" : ""}
                      </option>
                    ))}
                  </select>
                  {habitOf(r)?.tracking_type === "numeric" ? (
                    <div className="input-with-unit">
                      <input
                        className="input"
                        type="number"
                        min={0}
                        step="any"
                        aria-label={`Challenge goal for requirement ${i + 1}`}
                        title="Challenge goal (replaces the habit's goal while the challenge runs)"
                        value={r.target}
                        onChange={(e) => updateRow(r.key, { target: e.target.value })}
                      />
                      <span className="muted small">{habitOf(r)?.unit ?? ""}</span>
                    </div>
                  ) : (
                    <span className="req-spacer" />
                  )}
                  <button
                    type="button"
                    className="btn btn-small"
                    aria-label={`Remove requirement ${i + 1}`}
                    onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <p className="small muted">{water ? `Link a requirement to ${water.name} for automatic water credit.` :
              <>To sync water automatically, <Link className="link-button" href="/nutrition#water">set up water tracking</Link> before starting.</>}</p>
            <button
              type="button"
              className="link-button"
              onClick={() => setRows((all) => [...all, { key: 1+Math.max(0,...all.map(r=>r.key)), label: "", habit_id: null, target: "" }])}
            >
              + Add requirement
            </button>
          </fieldset>

          {error && (
            <p className="form-message" role="alert">
              {error}
            </p>
          )}

          <div className="card-actions">
            {!planning && <button type="submit" className="btn btn-primary" disabled={busy || draft.disabled || !!pending}>
              {busy ? "Starting…" : "Start challenge"}
            </button>}
            <button type="button" className="btn" onClick={onCancel} disabled={busy}>
              {draft.status?"Close":"Cancel"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
