"use client";
// Today page: pick a day, see each active habit's progress for that day (or
// its week), and log it; plus scheduled workouts, the challenge, and the
// journal, in the order chosen in Settings → Dashboard & layout. Loads the
// whole Monday–Sunday week of logs so weekly habits can show their totals.

import { Fragment, useEffect, useMemo, useState } from "react";
import { pending, queue } from "@/lib/checkins";
import { useAuth } from "@/components/auth/AuthProvider";
import Card from "@/components/Card";
import { QuickWater } from "@/components/water/WaterCard";
import { waterHabit } from "@/lib/water";
import { usePrefs } from "@/lib/prefsStore";
import QuickMeal from "./QuickMeal";
import DateSwitcher from "./DateSwitcher";
import HabitSnooze from "./HabitSnooze";
import HabitLogRow from "./HabitLogRow";
import ActiveChallengeCard from "./ActiveChallengeCard";
import JournalCard from "./JournalCard";
import ScheduledWorkoutsCard from "./ScheduledWorkoutsCard";
import DayReviewCard, {YesterdayReview} from "./DayReviewCard";
import {TodayDrafts} from "../drafts/Drafts";
import TodayGreeting from "./TodayGreeting";
import { listHabits } from "@/lib/data/habits";
import { clearLog, listLogsBetween, setLogValue } from "@/lib/data/logs";
import { addDays, toDateKey, todayKey, weekRange } from "@/lib/dates";
import { listWorkouts } from "@/lib/data/workouts";
import { buildCredit, combinedValue } from "@/lib/workoutCredit";
import { arrangeHabits, type SectionId } from "@/lib/layout";
import { useLayout } from "@/lib/layoutStore";
import { habitProgress } from "@/lib/progress";
import { habitOn } from "@/lib/habits";
import {
  challengeError,
  loadActiveChallenge,
  type ActiveChallenge,
} from "@/lib/data/challenges";
import { applyChallengeGoals } from "@/lib/challenges";
import type { Habit, HabitLog, Workout } from "@/lib/types";
import Link from "next/link";

export default function TodayHabits() {
  // Start on ?date=YYYY-MM-DD when given (e.g. from the Progress journal list).
  const [date, setDate] = useState(() => {
    const param =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("date")
        : null;
    return param && /^\d{4}-\d{2}-\d{2}$/.test(param) && param <= todayKey()
      ? param
      : todayKey();
  });
  const [journalLink, setJournalLink] = useState(() => typeof window !== "undefined" && location.hash === "#journal");
  const [reviewLink,setReviewLink]=useState(()=>typeof window!=="undefined"&&new URLSearchParams(window.location.search).has("review"));
  const [focus]=useState(()=>typeof window==="undefined"?"":new URLSearchParams(window.location.search).get("reminders")??"");
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const user = useAuth().session!.user.id;
  const [loadedWeek,setLoadedWeek] = useState("");
  const [revision,setRevision] = useState(0);
  const [refreshed,setRefreshed]=useState(-1);
  const [logsRevision,setLogsRevision]=useState(-1);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [error, setError] = useState("");
  const [challenge, setChallenge] = useState<ActiveChallenge | null>(null);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [challengeMsg, setChallengeMsg] = useState("");
  useEffect(()=>{
    const refresh=()=>setRevision(n=>n+1);
    const reviewRefresh=()=>{
      if(navigator.onLine && !pending(user).length){
        setError("");setChallengeMsg("");refresh();
      }
    };
    window.addEventListener("momentm:activity",refresh);
    window.addEventListener("momentm:refresh",refresh);
    window.addEventListener("momentm:review-refresh",reviewRefresh);
    return ()=>{
      window.removeEventListener("momentm:activity",refresh);
      window.removeEventListener("momentm:refresh",refresh);
      window.removeEventListener("momentm:review-refresh",reviewRefresh);
    };
  },[user]);
  // Settings → Dashboard & layout: section order/visibility, habit order.
  const layout = useLayout();

  const week = useMemo(() => weekRange(date), [date]);

  // Reload the sources behind review scores together, including after resuming.
  useEffect(()=>{
    let live=true;
    Promise.allSettled([listHabits(),listWorkouts(),loadActiveChallenge()] as const).then(([h,w,c])=>{
      if(!live)return;
      if(h.status==="fulfilled")setHabits(h.value);else setError(friendlyError(h.reason));
      if(w.status==="fulfilled")setWorkouts(w.value);else setError(friendlyError(w.reason));
      if(c.status==="fulfilled")setChallenge(c.value);else setChallengeMsg(challengeError(c.reason));
      setRefreshed(revision);
    });
    return ()=>{live=false;};
  },[revision]);

  // Logs reload whenever the selected week changes.
  useEffect(() => {
    let cancelled = false;
    listLogsBetween(week.start, week.end)
      .then((rows) => {
        if(cancelled) return;
        setLogs(rows);
        setLoadedWeek(week.start);
        setLogsRevision(revision);
      })
      .catch((err: Error) => !cancelled && setError(friendlyError(err)));
    return () => {
      cancelled = true;
    };
  }, [week.start, week.end,revision]);

  // Active habits that already existed on the selected day, with any
  // challenge goals applied.
  // Each habit with the goal it had on this day, then any challenge goal on top.
  const goals = applyChallengeGoals((habits ?? []).map((h) => habitOn(h, date)), challenge, date);
  const {water:waterSettings} = usePrefs();
  const water = waterHabit(habits??[],waterSettings?.habitId);
  const separate = waterSettings?.separate;
  const challengeWater = water && goals.overridden.has(water.id)
    ? goals.habits.find(h=>h.id===water.id)?.target : undefined;
  if (water && separate && challengeWater!=null) {
    goals.habits=goals.habits.map(h=>h.id===water.id?habitOn(water,date):h);
    goals.overridden.delete(water.id);
  }
  const visible = goals.habits.filter(
    (h) => !h.archived_at && toDateKey(new Date(h.created_at)) <= date,
  );
  const logFor = (habitId: string) =>
    logs.find((l) => l.habit_id === habitId && l.log_date === date);
  const credit = useMemo(
    () => buildCredit(habits ?? [], workouts),
    [habits, workouts],
  );
  const weekTotalFor = (habitId: string) => {
    const logged = logs
      .filter((l) => l.habit_id === habitId)
      .reduce((sum, l) => sum + Number(l.value), 0);
    let fromWorkouts = 0;
    for (let i = 0; i < 7; i++)
      fromWorkouts += credit(habitId, addDays(week.start, i));
    return logged + fromWorkouts;
  };
  // Met for the day (or week): used to move finished habits down if chosen.
  const isDone = (h: Habit) => {
    const status = habitProgress(
      h,
      combinedValue(logFor(h.id), credit(h.id, date)),
      weekTotalFor(h.id),
    ).status;
    return status === "done" || status === "within_limit";
  };
  const daily = arrangeHabits(
    visible.filter((h) => h.frequency === "daily"),
    layout,
    isDone,
  );
  const weekly = arrangeHabits(
    visible.filter((h) => h.frequency === "weekly"),
    layout,
    isDone,
  );

  async function change(habitId: string, value: number | null) {
    if(loadedWeek!==week.start) throw Error("Wait for this week’s entries to load.");
    if(pending(user).some(i=>i.habit===habitId && i.date===date))
      throw Error("A total is pending. Sync before changing it again.");
    if(!navigator.onLine) {
      const h=daily.find(h=>h.id===habitId);
      if(!h || value===null || date!==todayKey()) throw Error("Reconnect before making this change.");
      const old=logFor(habitId);
      queue({user,habit:habitId,date,value,name:h.name,base:old?{id:old.id,updated_at:old.updated_at}:null});
      const now=new Date().toISOString();
      const row={id:old?.id??"pending",user_id:user,habit_id:habitId,log_date:date,value,created_at:old?.created_at??now,updated_at:now};
      setLogs(all=>[...all.filter(l=>l.habit_id!==habitId || l.log_date!==date),row]);
      return;
    }
    if (value === null) {
      await clearLog(habitId, date);
      setLogs((all) =>
        all.filter((l) => !(l.habit_id === habitId && l.log_date === date)),
      );
    } else {
      const saved = await setLogValue(habitId, date, value);
      setLogs((all) => [
        ...all.filter((l) => !(l.habit_id === habitId && l.log_date === date)),
        saved,
      ]);
    }
  }

  function renderSection(id: SectionId) {
    if (id === "water") {
      if (!habits) return null;
      const linked = visible.find(h=>h.id===water?.id);
      if (water && !linked) return null;
      return <QuickWater date={date} habit={linked} goal={linked?.target} challenge={challengeWater}
        value={linked ? logFor(linked.id)?.value : undefined}
        save={async amount=>{if(linked)await change(linked.id,amount);}}/>;
    }
    if (id === "nutrition") return <QuickMeal key={date} date={date} />;
    if (id === "habits")
      return (
        <>
          {habits !== null && visible.length === 0 && (
            <Card>
              <p>
                No habits to track on this day.{" "}
                <Link href="/habits" className="link-button">
                  Create a habit
                </Link>
              </p>
            </Card>
          )}
          {daily.some(h=>!focused.includes(h)) && (
            <div>
              <h2 className="group-title">Daily</h2>
              {renderRows(daily.filter(h=>!focused.includes(h)))}
            </div>
          )}
          {weekly.some(h=>!focused.includes(h)) && (
            <div>
              <h2 className="group-title">This week</h2>
              {renderRows(weekly.filter(h=>!focused.includes(h)))}
            </div>
          )}
        </>
      );
    if (id === "workouts")
      return <ScheduledWorkoutsCard date={date} workouts={workouts} />;
    if (id === "challenge")
      return (
        <>
          {challengeMsg && <p className="muted small">{challengeMsg}</p>}
          {habits !== null && challenge && (
            <ActiveChallengeCard
              date={date}
              active={challenge}
              workouts={workouts}
              onActiveChange={setChallenge}
              habits={habits}
              logs={logs}
              credit={credit}
            />
          )}
        </>
      );
    return <JournalCard key={`journal-${date}`} date={date} resume={journalLink} onResume={(day) => {
      setJournalLink(true);
      setDate(day);
    }} />;
  }

  const focused=focus&&date===todayKey()?visible.filter(h=>focus==="all"||focus.split(",").includes(h.id)):[];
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
          footer={focused.includes(h)&&!isDone(h)&&h.goal_direction==="at_least"?<HabitSnooze id={h.id}/>:undefined}
          anchorId={`habit-${h.id}`}
        />
      ))}
    </ul>
  );

  return (
    <section className="stack">
      {date===todayKey() && <TodayDrafts date={date}/>}
      {layout.showReview && date===todayKey() && <YesterdayReview date={addDays(date,-1)} onResume={()=>{
        setReviewLink(true);setDate(addDays(date,-1));
      }}/>}
      {focus&&focused.length>0&&<Card title="Habit reminders">{renderRows(focused)}{focused.every(isDone)&&<p>All caught up!</p>}</Card>}
      {/* Top row: greeting + day picker, with the end-of-day review beside them. */}
      <div className="today-top">
        <div className="today-top-left">
          <TodayGreeting />
          <DateSwitcher date={date} onChange={day=>{setReviewLink(false);setDate(day);}} />
        </div>
        {habits !== null && (layout.showReview||reviewLink) && (
          <DayReviewCard
            key={`review-${date}`}
            date={date}
            daily={daily}
            allHabits={habits}
            logs={logs}
            credit={credit}
            challenge={challenge}
            workouts={workouts}
            sourceError={error||challengeMsg}
            ready={loadedWeek===week.start && refreshed===revision && logsRevision===revision}
            waterId={water?.id}
            autoOpen={reviewLink}
            onClose={()=>setReviewLink(false)}
            onJournal={()=>{
              setJournalLink(true);
              requestAnimationFrame(()=>document.getElementById("journal")?.scrollIntoView());
            }}
            onChange={change}
          />
        )}
      </div>

      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}

      {habits === null && !error && <p className="muted">Loading habits…</p>}

      {/* Sections in the order chosen in Settings; hidden ones are skipped. */}
      {layout.sections
        .filter((sec) => sec.visible || (journalLink && sec.id === "journal"))
        .map((sec) => (
          <Fragment key={sec.id}>{renderSection(sec.id)}</Fragment>
        ))}
    </section>
  );
}

function friendlyError(err: Error) {
  if (err.message.includes("Could not find the table"))
    return "A database table is missing. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return err.message;
}
