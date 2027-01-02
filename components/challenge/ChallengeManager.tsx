"use client";
// Challenge page: the running challenge (day counter, daily checklist, cheat
// days, restart/finish prompts), a form to start one, and past challenges.
// Status changes (restart, finish, end) only happen when the user clicks.

import { useCallback, useEffect, useState } from "react";
import Card from "@/components/Card";
import DateSwitcher from "@/components/today/DateSwitcher";
import EditRequirement from "./EditRequirement";
import ChallengeChecklist from "./ChallengeChecklist";
import SetupDrafts,{useSetupDrafts} from "../drafts/SetupDrafts";
import ChallengeStartForm from "./ChallengeStartForm";
import ConfirmButton from "@/components/ui/ConfirmButton";
import {
  challengeError,
  createChallenge,
  listChallenges,
  listPauses,
  loadActiveChallenge,
  pauseChallenge,
  resumeChallenge,
  setChallengeStatus,
  setCheatDay,
  setCheck,
  setExemption,
  type ActiveChallenge,
  type NewChallenge,
  type NewRequirement,
} from "@/lib/data/challenges";
import { listHabits } from "@/lib/data/habits";
import { listWorkouts } from "@/lib/data/workouts";
import { buildCredit } from "@/lib/workoutCredit";
import { clearLog, listLogsBetween, setLogValue } from "@/lib/data/logs";
import {
  dayComplete,
  dayNumber,
  isCheatDay,
  isPausedOn,
  summarize,
  type ChallengeData,
} from "@/lib/challenges";
import { formatDayLabel, formatLongDate, todayKey } from "@/lib/dates";
import type { Challenge, ChallengePause, ChallengeStatus, Habit, HabitLog, Workout } from "@/lib/types";

const STATUS_LABEL: Record<ChallengeStatus, string> = {
  active: "Active",
  completed: "Completed",
  failed: "Restarted / failed",
  ended: "Ended early",
};

export default function ChallengeManager() {
  const [history, setHistory] = useState<Challenge[]>([]);
  const [historyPauses, setHistoryPauses] = useState<ChallengePause[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [active, setActive] = useState<ActiveChallenge | null>(null);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [loaded, setLoaded] = useState(false);
  const {rows,opening,open,close}=useSetupDrafts("challenge");
  const [editing,setEditing]=useState("");
  const [date, setDate] = useState(todayKey);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [all, hs, act, ws, ps] = await Promise.all([
        listChallenges(),
        listHabits(),
        loadActiveChallenge(),
        listWorkouts(),
        listPauses(),
      ]);
      setHistoryPauses(ps);
      setWorkouts(ws);
      setHistory(all.filter((c) => c.status !== "active"));
      setHabits(hs);
      setActive(act);
      setLogs(act ? await listLogsBetween(act.challenge.start_date, todayKey()) : []);
      setError("");
    } catch (err) {
      setError(challengeError(err as Error));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data on mount
    load();
  }, [load]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(challengeError(err as Error));
    } finally {
      setBusy(false);
    }
  }

  async function start(challenge: NewChallenge, requirements: NewRequirement[],recordId:string) {
    await createChallenge(challenge, requirements,recordId);
    close();
    setDate(todayKey());
    await load();
  }

  if (!loaded) return <p className="muted">Loading challenge…</p>;

  const today = todayKey();
  const errorBox = error && (
    <p className="form-message" role="alert">
      {error}
    </p>
  );

  const planner=opening?<Card title={active?"Plan a challenge":"Start a challenge"}>
    <ChallengeStartForm key={opening.row?.id??"new"} habits={habits} resume={opening.row}
      planning={!!active} onStart={start} onCancel={close}/>
  </Card>:<>
    <SetupDrafts kind="challenge" rows={rows} open={open}/>
    {active?<button className="btn" onClick={()=>open()}>Plan another challenge</button>:
      <Card title="No active challenge">
        <p>Challenges are optional. Pick a preset or build your own daily checklist.</p>
        <div className="card-actions">
          <button type="button" className="btn btn-primary" onClick={()=>open()}>Start a challenge</button>
        </div>
      </Card>}
  </>;

  if (!active || opening) {
    return (
      <div className="stack">
        {errorBox}
        {planner}
        <History list={history} pauses={historyPauses} />
      </div>
    );
  }

  // ---------- Active challenge ----------
  const { challenge } = active;
  const data: ChallengeData = { ...active, habits, logs, workouts, credit: buildCredit(habits, workouts) };
  const s = summarize(challenge, data, today);
  const pauses = active.pauses;
  const ongoingPause = pauses.find((p) => p.end_date === null);
  const dayN = dayNumber(challenge, date, pauses, today);
  const pausedDay = isPausedOn(date, pauses, today);
  const inRange = date >= challenge.start_date && date <= s.end;
  const flexible = challenge.mode === "flexible";
  const cheat = isCheatDay(date, data);
  const complete = inRange && !pausedDay && dayComplete(challenge, date, data);
  const shownDay = Math.min(Math.max(s.today, 0), challenge.length_days);

  async function onCheck(requirementId: string, on: boolean) {
    await setCheck(requirementId, date, on);
    setActive((a) =>
      a && {
        ...a,
        checks: on
          ? [...a.checks, { id: `${requirementId}-${date}`, requirement_id: requirementId, check_date: date }]
          : a.checks.filter((c) => !(c.requirement_id === requirementId && c.check_date === date)),
      },
    );
  }

  async function onExempt(requirementId: string, on: boolean) {
    const saved = await setExemption(requirementId, date, on);
    setActive(
      (a) =>
        a && {
          ...a,
          exemptions: saved
            ? [...a.exemptions.filter((e) => !(e.requirement_id === requirementId && e.exempt_date === date)), saved]
            : a.exemptions.filter((e) => !(e.requirement_id === requirementId && e.exempt_date === date)),
        },
    );
  }

  async function onHabitChange(habitId: string, value: number | null) {
    if (value === null) {
      await clearLog(habitId, date);
      setLogs((all) => all.filter((l) => !(l.habit_id === habitId && l.log_date === date)));
    } else {
      const saved = await setLogValue(habitId, date, value);
      setLogs((all) => [...all.filter((l) => !(l.habit_id === habitId && l.log_date === date)), saved]);
    }
  }

  const toggleCheat = (on: boolean) =>
    run(async () => {
      await setCheatDay(challenge.id, date, on);
      setActive((a) =>
        a && {
          ...a,
          cheatDays: on
            ? [...a.cheatDays, { id: date, challenge_id: challenge.id, day_date: date }]
            : a.cheatDays.filter((c) => c.day_date !== date),
        },
      );
    });

  const restart = () =>
    run(async () => {
      await setChallengeStatus(challenge.id, "failed", today);
      await createChallenge(
        { ...pickSettings(challenge), start_date: today },
        active.requirements.map((r) => ({ label: r.label, habit_id: r.habit_id, target: r.target,workout_rule:r.workout_rule })),
      );
      setDate(today);
      await load();
    });

  const pause = () =>
    run(async () => {
      const p = await pauseChallenge(challenge.id, today);
      setActive((a) => a && { ...a, pauses: [...a.pauses, p] });
    });

  const resume = () =>
    run(async () => {
      if (!ongoingPause) return;
      await resumeChallenge(ongoingPause, today);
      setActive(
        (a) =>
          a && {
            ...a,
            pauses:
              today <= ongoingPause.start_date
                ? a.pauses.filter((p) => p.id !== ongoingPause.id)
                : a.pauses.map((p) => (p.id === ongoingPause.id ? { ...p, end_date: today } : p)),
          },
      );
    });

  const finish = (status: ChallengeStatus) =>
    run(async () => {
      await setChallengeStatus(challenge.id, status, today);
      await load();
    });

  return (
    <div className="stack">
      {errorBox}

      <Card title={challenge.name}>
        <p className="challenge-day">
          {s.today < 1 ? `Starts ${formatLongDate(challenge.start_date)}` : `Day ${shownDay} of ${challenge.length_days}`}
          {s.paused && <span className="status-pill pill-in_progress">Paused</span>}
        </p>
        <div className="progress-bar" aria-hidden="true">
          <span style={{ width: `${Math.round((shownDay / challenge.length_days) * 100)}%` }} />
        </div>
        <p className="muted small">
          {flexible ? "Flexible" : "Hardcore"} · {formatLongDate(challenge.start_date)} to {formatLongDate(s.end)}
          {s.pausedDays > 0 && ` · ${s.pausedDays} paused ${s.pausedDays === 1 ? "day" : "days"}`}
          {s.exemptionsUsed > 0 && ` · ${s.exemptionsUsed} ${s.exemptionsUsed === 1 ? "exemption" : "exemptions"} used`}
        </p>
        {!s.finished && <details className="stack-tight">
          <summary className="link-button">Edit challenge</summary>
          <p className="small muted">Choose a requirement to change its name, linked habit or workout goal.</p>
          {active.requirements.map(r=><div key={r.id} className="stack-tight">
            <button type="button" className="btn" onClick={()=>setEditing(editing===r.id?"":r.id)}>{editing===r.id?"Cancel edit":r.label}</button>
            {editing===r.id && <EditRequirement row={r} habits={habits} done={async()=>{await load();setEditing("");setDate(todayKey());}}/>}
          </div>)}
        </details>}
        {ongoingPause ? (
          <div className="pause-row">
            <p className="small">
              <strong>Paused since {formatLongDate(ongoingPause.start_date)}.</strong> The day counter is frozen and
              the end date moves later until you resume.
            </p>
            <button type="button" className="btn btn-primary btn-small" disabled={busy} onClick={resume}>
              Resume challenge
            </button>
          </div>
        ) : (
          s.today >= 1 &&
          !s.finished && (
            <div className="card-actions">
              <ConfirmButton
                label="Pause challenge"
                small
                question="Pause starting today? Today and the days until you resume won't count, and the end date moves later."
                confirmLabel="Pause"
                disabled={busy}
                onConfirm={pause}
              />
            </div>
          )
        )}
        <div className="stat-grid">
          <div className="stat-tile">
            <span className="stat-label">Days completed</span>
            <span className="stat-value">{s.completedDays}</span>
          </div>
          <div className="stat-tile">
            <span className="stat-label">Days missed</span>
            <span className="stat-value">{s.missedDays.length}</span>
          </div>
          {flexible && (
            <div className="stat-tile">
              <span className="stat-label">Cheat days left</span>
              <span className="stat-value">
                {s.cheatDaysLeft} / {challenge.cheat_days_allowed}
              </span>
            </div>
          )}
        </div>
      </Card>

      {s.failed && (
        <div className="challenge-banner danger">
          <p>
            <strong>You missed Day {dayNumber(challenge, s.missedDays[0], pauses, today)}</strong> (
            {formatDayLabel(s.missedDays[0])}). In Hardcore mode a missed day means starting over at Day 1.
          </p>
          <p className="muted small">
            If you actually did everything that day, go back to it with the arrows below and check it off.
          </p>
          <div className="card-actions">
            <ConfirmButton
              label="Restart at Day 1"
              question="Restart at Day 1 today? This attempt is saved in your history as failed."
              confirmLabel="Restart"
              disabled={busy}
              onConfirm={restart}
            />
            <button type="button" className="btn" onClick={() => setDate(s.missedDays[0])}>
              Go to that day
            </button>
          </div>
        </div>
      )}

      {flexible && s.missedDays.length > 0 && !s.finished && (
        <div className="challenge-banner">
          <p>
            Missed days:{" "}
            {s.missedDays.map((d, i) => (
              <span key={d}>
                {i > 0 && ", "}
                <button type="button" className="link-button" onClick={() => setDate(d)}>
                  Day {dayNumber(challenge, d, pauses, today)}
                </button>
              </span>
            ))}
          </p>
          <p className="muted small">Open a day to check items off late or use a cheat day.</p>
        </div>
      )}

      {s.finished && !s.failed && (
        <div className="challenge-banner success">
          <p>
            <strong>You reached the end of {challenge.name}!</strong> {s.completedDays} of{" "}
            {challenge.length_days} days completed.
          </p>
          <div className="card-actions">
            <ConfirmButton
              label="Finish challenge"
              question="Mark this challenge as completed?"
              confirmLabel="Finish"
              disabled={busy}
              onConfirm={() => finish("completed")}
            />
          </div>
        </div>
      )}

      <section className="stack">
        <DateSwitcher date={date} onChange={setDate} />
        {!inRange ? (
          <p className="muted">
            {date < challenge.start_date ? "This day is before the challenge started." : "This day is after the challenge ended."}
          </p>
        ) : pausedDay ? (
          <p className="muted">The challenge was paused on this day, so it doesn&apos;t count.</p>
        ) : (
          <>
            <h2 className="group-title">
              Day {dayN} checklist
              {complete && <span className="status-pill pill-done">{cheat ? "Cheat day" : "Complete"}</span>}
            </h2>
            <ChallengeChecklist
              date={date}
              data={data}
              onCheck={onCheck}
              onHabitChange={onHabitChange}
              onExempt={onExempt}
            />
            {flexible &&
              (cheat ? (
                <p className="muted small">
                  This day is a cheat day.{" "}
                  <button type="button" className="link-button" disabled={busy} onClick={() => toggleCheat(false)}>
                    Remove cheat day
                  </button>
                </p>
              ) : (
                !complete &&
                s.cheatDaysLeft > 0 && (
                  <button
                    type="button"
                    className="btn btn-small"
                    disabled={busy}
                    onClick={() => toggleCheat(true)}
                  >
                    Use a cheat day ({s.cheatDaysLeft} left)
                  </button>
                )
              ))}
          </>
        )}
      </section>

      <div className="card-actions">
        <ConfirmButton
          label="End challenge"
          danger
          small
          question={`End ${challenge.name} now? It moves to your history.`}
          confirmLabel="End challenge"
          disabled={busy}
          onConfirm={() => finish("ended")}
        />
      </div>

      {planner}
      <History list={history} pauses={historyPauses} />
    </div>
  );
}

function pickSettings(c: Challenge): Omit<NewChallenge, "start_date"> {
  return {
    name: c.name,
    length_days: c.length_days,
    mode: c.mode,
    cheat_days_allowed: c.cheat_days_allowed,
  };
}

function History({ list, pauses }: { list: Challenge[]; pauses: ChallengePause[] }) {
  if (list.length === 0) return null;
  return (
    <section>
      <h2 className="group-title">History</h2>
      <ul className="habit-list">
        {list.map((c) => (
          <li key={c.id} className="habit-row">
            <div className="habit-summary">
              <span className="habit-name">{c.name}</span>
              <span className="muted small">
                {STATUS_LABEL[c.status]} · {formatLongDate(c.start_date)}
                {c.ended_on && ` to ${formatLongDate(c.ended_on)}`}
                {c.ended_on &&
                  ` · reached Day ${Math.min(
                    dayNumber(c, c.ended_on, pauses.filter((p) => p.challenge_id === c.id), c.ended_on),
                    c.length_days,
                  )} of ${c.length_days}`}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
