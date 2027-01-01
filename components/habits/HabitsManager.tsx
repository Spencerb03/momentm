"use client";
// The Habits page: lists active habits by category, lets the user create,
// edit, archive, restore and delete them. All saving goes through lib/data.

import { useEffect, useState } from "react";
import SetupDrafts,{useSetupDrafts} from "../drafts/SetupDrafts";
import HabitForm from "./HabitForm";
import Card from "@/components/Card";
import ConfirmButton from "@/components/ui/ConfirmButton";
import {
  archiveHabit,
  createHabit,
  deleteHabit,
  listHabits,
  restoreHabit,
  updateHabit,
} from "@/lib/data/habits";
import { EMPTY_HABIT, PRESET_CATEGORIES, categoryLabel, describeGoal } from "@/lib/habits";
import type { Habit, HabitInput } from "@/lib/types";

export default function HabitsManager() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const {opening,rows,open,close}=useSetupDrafts("habit");
  const original=habits.find(h=>h.id===opening?.editId);
  const editing=opening?.editId;

  useEffect(() => {
    listHabits()
      .then(setHabits)
      .catch((err: Error) => setError(friendlyError(err)))
      .finally(() => setLoading(false));
  }, []);

  // Replace one habit in the list with its saved version.
  const replace = (saved: Habit) =>
    setHabits((list) => list.map((h) => (h.id === saved.id ? saved : h)));

  async function run(action: () => Promise<void>) {
    setError("");
    try {
      await action();
    } catch (err) {
      setError(friendlyError(err as Error));
    }
  }

  const active = habits.filter((h) => !h.archived_at);
  const archived = habits.filter((h) => h.archived_at);

  if (loading) return <p className="muted">Loading habits…</p>;

  return (
    <div className="stack">
      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}

      {opening ? (editing && (!original || original.archived_at) ?
        <Card><p>Restore the archived habit before resuming. If it was deleted, the draft is still in Drafts.</p>
          <button className="btn" onClick={close}>Close</button></Card> :
        <HabitForm key={opening.row?.id??editing??"new"} resume={opening.row} editId={editing}
          title={original?"Edit habit":"New habit"} initial={original??EMPTY_HABIT}
          submitLabel={original?"Save changes":"Create habit"} onCancel={close}
          onSubmit={async(input:HabitInput,recordId)=>{
            if(original) replace(await updateHabit(original,input));
            else {
              const saved=await createHabit(input,recordId);
              setHabits(list=>[...list,saved]);
            }
            close();
          }}
          onDelete={original?async()=>{
            await deleteHabit(original.id);
            setHabits(list=>list.filter(h=>h.id!==original.id));
            close();
          }:undefined}/>
      ) : <>
        <SetupDrafts kind="habit" rows={rows} open={open}/>
        <div><button type="button" className="btn btn-primary" onClick={()=>open()}>+ New habit</button></div>
      </>}
      {!active.length && !opening && <Card><p>No active habits yet. Create your first one to get started.</p></Card>}
      {groupByCategory(active).map(([category, items]) => (
        <section key={category} className="habit-group">
          <h2 className="group-title">{categoryLabel(category)}</h2>
          <ul className="habit-list">
            {items.map((habit) =>
                <li key={habit.id} className="habit-row">
                  <HabitSummary habit={habit} />
                  <div className="row-actions">
                    <button type="button" className="btn btn-small" disabled={!!opening} onClick={()=>{
                      open(rows.find(row=>row.content?.fields.editId===habit.id),habit.id);
                      window.scrollTo(0,0);
                    }}>
                      Edit
                    </button>
                    <button disabled={!!opening}
                      type="button"
                      className="btn btn-small"
                      onClick={() => run(async () => replace(await archiveHabit(habit.id)))}
                    >
                      Archive
                    </button>
                  </div>
                </li>,
            )}
          </ul>
        </section>
      ))}

      {archived.length > 0 && (
        <details className="archived">
          <summary>Archived ({archived.length})</summary>
          <p className="muted small">Archived habits keep their history and can be restored anytime.</p>
          <ul className="habit-list">
            {archived.map((habit) => (
              <li key={habit.id} className="habit-row is-archived">
                <HabitSummary habit={habit} showCategory />
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={() => run(async () => replace(await restoreHabit(habit.id)))}
                  >
                    Restore
                  </button>
                  <ConfirmButton
                    label="Delete"
                    danger
                    small
                    question={`Permanently delete "${habit.name}" and its history? This can't be undone.`}
                    confirmLabel="Delete"
                    onConfirm={() =>
                      run(async () => {
                        await deleteHabit(habit.id);
                        setHabits((list) => list.filter((h) => h.id !== habit.id));
                      })
                    }
                  />
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function HabitSummary({ habit, showCategory = false }: { habit: Habit; showCategory?: boolean }) {
  return (
    <div className="habit-summary">
      <span className="habit-name">{habit.name}</span>
      <span className="muted small">
        {showCategory && `${categoryLabel(habit.category)} · `}
        {describeGoal(habit)}
        {" · "}
        {habit.tracking_type === "checkbox" ? "Checkbox" : "Amount"}
      </span>
    </div>
  );
}

/** Preset categories first (in their usual order), then custom ones A–Z. */
function groupByCategory(list: Habit[]): [string, Habit[]][] {
  const groups = new Map<string, Habit[]>();
  for (const h of list) groups.set(h.category, [...(groups.get(h.category) ?? []), h]);
  const presetOrder: string[] = PRESET_CATEGORIES.map((c) => c.key);
  return [...groups.entries()].sort(([a], [b]) => {
    const ia = presetOrder.indexOf(a), ib = presetOrder.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.localeCompare(b);
  });
}

function friendlyError(err: Error) {
  if (err.message.includes("Could not find the table"))
    return "The habits table doesn't exist yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return err.message;
}
