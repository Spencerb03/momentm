"use client";
// Today page habits section: pick a day, see each active habit's progress for
// that day (or its week), and log it. Loads the whole Monday–Sunday week of
// logs so weekly habits can show their totals.

import { useEffect, useMemo, useState } from "react";
import Card from "@/components/Card";
import DateSwitcher from "./DateSwitcher";
import HabitLogRow from "./HabitLogRow";
import ActiveChallengeCard from "./ActiveChallengeCard";
import JournalCard from "./JournalCard";
import ScheduledWorkoutsCard from "./ScheduledWorkoutsCard";
import DayReviewCard from "./DayReviewCard";
import TodayGreeting from "./TodayGreeting";
import { listHabits } from "@/lib/data/habits";
import { clearLog, listLogsBetween, setLogValue } from "@/lib/data/logs";
import { addDays, toDateKey, todayKey, weekRange } from "@/lib/dates";
import { listWorkouts } from "@/lib/data/workouts";
import { buildCredit } from "@/lib/workoutCredit";
import { challengeError, loadActiveChallenge, type ActiveChallenge } from "@/lib/data/challenges";
import { applyChallengeGoals } from "@/lib/challenges";
import type { Habit, HabitLog, Workout } from "@/lib/types";
import Link from "next/link";

export default function TodayHabits() {
  // Start on ?date=YYYY-MM-DD when given (e.g. from the Progress journal list).
  const [date, setDate] = useState(() => {
    const param = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("date") : null;
    return param && /^\d{4}-\d{2}-\d{2}$/.test(param) && param <= todayKey() ? param : todayKey();
  });
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [error, setError] = useState("");
  const [challenge, setChallenge] = useState<ActiveChallenge | null>(null);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [challengeMsg, setChallengeMsg] = useState("");

  const week = useMemo(() => weekRange(date), [date]);

  // Habits load once.
  useEffect(() => {
    listHabits()
      .then(setHabits)
      .catch((err: Error) => setError(friendlyError(err)));
  }, []);

  // Workouts count toward habits that opt in (calculated live).
  useEffect(() => {
    listWorkouts()
      .then(setWorkouts)
      .catch((err: Error) => setError(friendlyError(err)));
  }, []);

  // The running challenge (if any): its goals replace linked habits' goals.
  useEffect(() => {
    loadActiveChallenge()
      .then(setChallenge)
      .catch((err: Error) => setChallengeMsg(challengeError(err)));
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

  // Active habits that already existed on the selected day, with any
  // challenge goals applied.
  const goals = applyChallengeGoals(habits ?? [], challenge, date);
  const visible = goals.habits.filter(
    (h) => !h.archived_at && toDateKey(new Date(h.created_at)) <= date,
  );
  const daily = visible.filter((h) => h.frequency === "daily");
  const weekly = visible.filter((h) => h.frequency === "weekly");

  const logFor = (habitId: string) =>
    logs.find((l) => l.habit_id === habitId && l.log_date === date);
  const credit = useMemo(() => buildCredit(habits ?? [], workouts), [habits, workouts]);
  const weekTotalFor = (habitId: string) => {
    const logged = logs.filter((l) => l.habit_id === habitId).reduce((sum, l) => sum + Number(l.value), 0);
    let fromWorkouts = 0;
    for (let i = 0; i < 7; i++) fromWorkouts += credit(habitId, addDays(week.start, i));
    return logged + fromWorkouts;
  };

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
          challengeGoal={goals.overridden.has(h.id)}
          fromWorkouts={credit(h.id, date)}
          onChange={(value) => change(h.id, value)}
          anchorId={`habit-${h.id}`}
        />
      ))}
    </ul>
  );

  return (
    <section className="stack">
      {/* Top row: greeting + day picker, with the end-of-day review beside them. */}
      <div className="today-top">
        <div className="today-top-left">
          <TodayGreeting />
          <DateSwitcher date={date} onChange={setDate} />
        </div>
        {habits !== null && (
          <DayReviewCard
            key={`review-${date}`}
            date={date}
            daily={daily}
            allHabits={habits}
            logs={logs}
            credit={credit}
            challenge={challenge}
            workouts={workouts}
            onLogZero={(habitId) => change(habitId, 0)}
          />
        )}
      </div>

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

      <ScheduledWorkoutsCard date={date} workouts={workouts} />

      {challengeMsg && <p className="muted small">{challengeMsg}</p>}
      {habits !== null && challenge && (
        <ActiveChallengeCard
          date={date}
          active={challenge}
          onActiveChange={setChallenge}
          habits={habits}
          logs={logs}
          credit={credit}
        />
      )}

      <JournalCard key={`journal-${date}`} date={date} />

    </section>
  );
}

function friendlyError(err: Error) {
  if (err.message.includes("Could not find the table"))
    return "A database table is missing. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return err.message;
}
