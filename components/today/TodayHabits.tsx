"use client";
// Today page habits section: pick a day, see each active habit's progress for
// that day (or its week), and log it. Loads the whole Monday–Sunday week of
// logs so weekly habits can show their totals.

import { useEffect, useMemo, useState } from "react";
import Card from "@/components/Card";
import DateSwitcher from "./DateSwitcher";
import HabitLogRow from "./HabitLogRow";
import { listHabits } from "@/lib/data/habits";
import { clearLog, listLogsBetween, setLogValue } from "@/lib/data/logs";
import { toDateKey, todayKey, weekRange } from "@/lib/dates";
import type { Habit, HabitLog } from "@/lib/types";
import Link from "next/link";

export default function TodayHabits() {
  const [date, setDate] = useState(todayKey);
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [error, setError] = useState("");

  const week = useMemo(() => weekRange(date), [date]);

  // Habits load once.
  useEffect(() => {
    listHabits()
      .then(setHabits)
      .catch((err: Error) => setError(friendlyError(err)));
  }, []);

  // Logs reload whenever the selected week changes.
  useEffect(() => {
    let cancelled = false;
    listLogsBetween(week.start, week.end)
      .then((rows) => !cancelled && setLogs(rows))
      .catch((err: Error) => !cancelled && setError(friendlyError(err)));
    return () => {
      cancelled = true;
    };
  }, [week.start, week.end]);

  // Active habits that already existed on the selected day.
  const visible = (habits ?? []).filter(
    (h) => !h.archived_at && toDateKey(new Date(h.created_at)) <= date,
  );
  const daily = visible.filter((h) => h.frequency === "daily");
  const weekly = visible.filter((h) => h.frequency === "weekly");

  const logFor = (habitId: string) =>
    logs.find((l) => l.habit_id === habitId && l.log_date === date);
  const weekTotalFor = (habitId: string) =>
    logs.filter((l) => l.habit_id === habitId).reduce((sum, l) => sum + Number(l.value), 0);

  async function change(habitId: string, value: number | null) {
    if (value === null) {
      await clearLog(habitId, date);
      setLogs((all) => all.filter((l) => !(l.habit_id === habitId && l.log_date === date)));
    } else {
      const saved = await setLogValue(habitId, date, value);
      setLogs((all) => [
        ...all.filter((l) => !(l.habit_id === habitId && l.log_date === date)),
        saved,
      ]);
    }
  }

  const renderRows = (list: Habit[]) => (
    <ul className="log-list">
      {list.map((h) => (
        <HabitLogRow
          key={`${h.id}-${date}`}
          habit={h}
          log={logFor(h.id)}
          weekTotal={weekTotalFor(h.id)}
          onChange={(value) => change(h.id, value)}
        />
      ))}
    </ul>
  );

  return (
    <section className="stack">
      <DateSwitcher date={date} onChange={setDate} />

      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}

      {habits === null && !error && <p className="muted">Loading habits…</p>}

      {habits !== null && visible.length === 0 && (
        <Card>
          <p>
            No habits to track on this day. <Link href="/habits" className="link-button">Create a habit</Link>
          </p>
        </Card>
      )}

      {daily.length > 0 && (
        <div>
          <h2 className="group-title">Daily</h2>
          {renderRows(daily)}
        </div>
      )}

      {weekly.length > 0 && (
        <div>
          <h2 className="group-title">This week</h2>
          {renderRows(weekly)}
        </div>
      )}
    </section>
  );
}

function friendlyError(err: Error) {
  if (err.message.includes("Could not find the table"))
    return "A database table is missing. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return err.message;
}
