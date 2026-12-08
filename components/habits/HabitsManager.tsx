"use client";
// The Habits page: lists active habits by category, lets the user create,
// edit, archive, restore and delete them. All saving goes through lib/data.

import { useEffect, useState } from "react";
import HabitForm from "./HabitForm";
import Card from "@/components/Card";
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

type Editing = null | "new" | string; // string = id of the habit being edited

export default function HabitsManager() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Editing>(null);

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

      {editing === "new" ? (
        <HabitForm
          title="New habit"
          initial={EMPTY_HABIT}
          submitLabel="Create habit"
          onCancel={() => setEditing(null)}
          onSubmit={async (input: HabitInput) => {
            const saved = await createHabit(input);
            setHabits((list) => [...list, saved]);
            setEditing(null);
          }}
        />
      ) : (
        <div>
          <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
            + New habit
          </button>
        </div>
      )}

      {active.length === 0 && editing !== "new" && (
        <Card>
          <p>No active habits yet. Create your first one to get started.</p>
        </Card>
      )}

      {groupByCategory(active).map(([category, items]) => (
        <section key={category} className="habit-group">
          <h2 className="group-title">{categoryLabel(category)}</h2>
          <ul className="habit-list">
            {items.map((habit) =>
              editing === habit.id ? (
                <li key={habit.id}>
                  <HabitForm
                    title="Edit habit"
                    initial={habit}
                    submitLabel="Save changes"
                    onCancel={() => setEditing(null)}
                    onSubmit={async (input) => {
                      replace(await updateHabit(habit.id, input));
                      setEditing(null);
                    }}
                    onDelete={async () => {
                      await deleteHabit(habit.id);
                      setHabits((list) => list.filter((h) => h.id !== habit.id));
                      setEditing(null);
                    }}
                  />
                </li>
              ) : (
                <li key={habit.id} className="habit-row">
                  <HabitSummary habit={habit} />
                  <div className="row-actions">
                    <button type="button" className="btn btn-small" onClick={() => setEditing(habit.id)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-small"
                      onClick={() => run(async () => replace(await archiveHabit(habit.id)))}
                    >
                      Archive
                    </button>
                  </div>
                </li>
              ),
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
                  <button
                    type="button"
                    className="btn btn-small btn-danger"
                    onClick={() => {
                      const ok = window.confirm(
                        `Permanently delete "${habit.name}" and its history? This can't be undone.`,
                      );
                      if (ok)
                        run(async () => {
                          await deleteHabit(habit.id);
                          setHabits((list) => list.filter((h) => h.id !== habit.id));
                        });
                    }}
                  >
                    Delete
                  </button>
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
