"use client";
// Weekly schedule (Workouts page): one week (from the chosen week start) with
// planned workouts and whether each was done (a workout of that activity
// logged that day). Empty days show "Nothing planned" and a Rest day button.

import { cachedPrefs } from "@/lib/prefsStore";
import { useEffect, useState } from "react";
import { DateReminder, EventEditor } from "./ReminderEditors";
import { listEvents, setOccurrence, type DayEvent } from "@/lib/data/schedule";
import Link from "next/link";
import {useDrafts} from "@/components/drafts/Drafts";
import {pendingPlan,draftUrl,planDay} from "@/lib/workoutDrafts";
import {emptyWorkout} from "@/lib/workouts";
import {useStartWorkout} from "./LiveWorkout";
import PlanForm from "./PlanForm";
import { addDays, formatDayLabel, formatLongDate, parseDateKey, todayKey, weekRange } from "@/lib/dates";
import {
  createPlan,
  deletePlan,
  loadSchedule,
  markRestDay,
  scheduleError,
  skipPlan,
  unmarkRestDay,
  unskipPlan,
  updatePlan,
  type Schedule,
} from "@/lib/data/schedule";
import {
  describeRepeat,
  formatClock,
  occurrencesOn,
  planTime,
  weekdayIndex,
  type PlanStatus,
} from "@/lib/schedule";
import { planLabel, formatDuration } from "@/lib/workouts";
import type { PlannedWorkout, PlannedWorkoutInput, Workout } from "@/lib/types";

const STATUS: Record<PlanStatus, { text: string; pill: string }> = {
  done: { text: "Done", pill: "pill-done" },
  missed: { text: "Missed", pill: "pill-over_limit" },
  planned: { text: "Planned", pill: "pill-not_started" },
};

export default function WeeklySchedule({
  workouts,
  onLog,
}: {
  workouts: Workout[];
  onLog: (plan: PlannedWorkout, date: string) => void;
}) {
  const {entries}=useDrafts();
  const {active,ready,start}=useStartWorkout();
  const today = todayKey();
  const thisWeek = weekRange(today).start;
  const [target] = useState(
    () => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search),
  );
  const targetDay = target.get("day") ?? "";
  const [week, setWeek] = useState(() =>
    /^\d{4}-\d{2}-\d{2}$/.test(targetDay) ? weekRange(targetDay).start : thisWeek,
  );
  const [events, setEvents] = useState<DayEvent[]>([]);
  const [event, setEvent] = useState<DayEvent | null>(null);
  const [override, setOverride] = useState("");
  const [starting, setStarting] = useState(false);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [planDate, setPlanDate] = useState<string | null>(null);
  const [editing, setEditing] = useState<null | "new" | string>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    loadSchedule()
      .then(setSchedule)
      .catch((err: Error) => setError(scheduleError(err)));
  }, []);

  useEffect(() => {
    let current = true;
    listEvents(week, addDays(week, 6))
      .then((rows) => {
        if (current) setEvents(rows);
      })
      .catch(() => {
        if (current) setError("Calendar events unavailable.");
      });
    return () => {
      current = false;
    };
  }, [week]);
  const loaded = !!schedule;
  useEffect(() => {
    if (loaded && targetDay)
      document
        .getElementById("reminder-" + (target.get("plan") || target.get("event") || targetDay))
        ?.scrollIntoView({ block: "center" });
  }, [loaded, target, targetDay, events.length]);
  async function act(action: () => Promise<void>) {
    setError("");
    try {
      await action();
    } catch (err) {
      setError(scheduleError(err as Error));
    }
  }

  useEffect(() => {
    if (editing === "new" && planDate) {
      const title = document.getElementById("workout-schedule-title");
      title?.focus({ preventScroll: true });
      title?.scrollIntoView({ block: "start" });
    }
  }, [editing, planDate]);

  if (error && !schedule) return <p className="muted small">{error}</p>;
  if (!schedule) return <p className="muted small">Loading schedule…</p>;

  const { plans, skips, restDays } = schedule;
  const replacePlan = (updated: PlannedWorkout) =>
    setSchedule((cur) => cur && { ...cur, plans: cur.plans.map((p) => (p.id === updated.id ? updated : p)) });
  const favorites = workouts.filter((w) => w.favorite);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const label =
    week === thisWeek
      ? "This week"
      : week === addDays(thisWeek, 7)
        ? "Next week"
        : week === addDays(thisWeek, -7)
          ? "Last week"
          : `Week of ${formatLongDate(week)}`;

  const save = (id: string | null) => async (input: PlannedWorkoutInput,recordId:string) => {
    const saved = id ? await updatePlan(id, input) : await createPlan(input,recordId);
    setSchedule((s) => s && { ...s, plans: [...s.plans.filter((p) => p.id !== saved.id), saved] });
    setEditing(null);
  };

  const editingPlan = editing && editing !== "new" ? plans.find((p) => p.id === editing) : undefined;

  return (
    <section className="stack">
      <h2 id="workout-schedule-title" tabIndex={-1} className="group-title">
        Schedule
      </h2>

      {editing === "new" ? (
        <PlanForm
          key={planDate ?? "general"}
          title="Plan a workout"
          initial={{
            activity: "run",
            duration_minutes: cachedPrefs().default_duration,
            note: null,
            plan_date: planDate,
            weekdays: [],
            // A future week starts on its first day; this week starts today.
            start_date: planDate ?? (week > today ? week : today),
            start_time: null,
          }}
          favorites={favorites}
          onSubmit={save(null)}
          onCancel={() => setEditing(null)}
        />
      ) : editingPlan ? (
        <PlanForm
          title="Edit plan"
          key={editingPlan.id} editId={editingPlan.id} resume={entries.find(e=>e.id==="plan:"+editingPlan.id && e.content)}
          initial={editingPlan}
          favorites={favorites}
          onSubmit={save(editingPlan.id)}
          onCancel={() => setEditing(null)}
          onDelete={async () => {
            await deletePlan(editingPlan.id);
            setSchedule((s) => s && { ...s, plans: s.plans.filter((p) => p.id !== editingPlan.id) });
            setEditing(null);
          }}
        />
      ) : (
        <div className="card-actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setPlanDate(null);
              setEditing("new");
            }}
          >
            + Plan a workout
          </button>
        </div>
      )}

      {error && <p className="form-message">{error}</p>}

      <div className="date-switcher">
        <button
          type="button"
          className="btn btn-icon"
          aria-label="Previous week"
          onClick={() => setWeek(addDays(week, -7))}
        >
          ‹
        </button>
        <div className="date-label">
          <strong>{label}</strong>
          <span className="muted small">
            {formatLongDate(week)} – {formatLongDate(addDays(week, 6))}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-icon"
          aria-label="Next week"
          onClick={() => setWeek(addDays(week, 7))}
        >
          ›
        </button>
        {week !== thisWeek && (
          <button type="button" className="link-button small" onClick={() => setWeek(thisWeek)}>
            Back to this week
          </button>
        )}
      </div>

      <ul className="schedule-days">
        {days.map((date) => {
          const items = occurrencesOn(plans, skips, workouts, date, today);
          const skipped = plans.filter(
            (p) =>
              p.weekdays?.includes(weekdayIndex(date)) &&
              date >= p.start_date &&
              skips.some((s) => s.plan_id === p.id && s.skip_date === date),
          );
          const relative = date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : date === addDays(today, -1) ? "Yesterday" : null;
          const label = relative ?? formatDayLabel(date);
          const shortDate = parseDateKey(date).toLocaleDateString(undefined, {month:"short",day:"numeric"});
          const rest = restDays.some((r) => r.rest_date === date);
          return (
            <li
              id={"reminder-" + date}
              key={date}
              className={date === today ? "schedule-day today" : "schedule-day"}
            >
              <div className="schedule-date">
                <strong>{label}</strong>
                {relative && <time className="small muted" dateTime={date}>{shortDate}</time>}
              </div>
              <div className="schedule-items">
                {entries.map(row=>{
                  const p=pendingPlan(row);
                  if (!p || !(p.kind==="repeat" && p.weekdays.length ?
                    date>=p.start && p.weekdays.includes(weekdayIndex(date)) : date===planDay(p))) return null;
                  return <Link key={row.id} href={row.conflict?"/drafts":draftUrl(row.id)}
                    className="schedule-item" style={{opacity:.76,borderStyle:"dashed"}}>
                    <span className="badge">Draft</span> {row.content?.title} {p.time}
                  </Link>;
                })}
                {events
                  .filter((e) => e.event_date === date)
                  .map((e) => (
                    <div id={"reminder-" + e.id} className="schedule-item" key={e.id}>
                      <strong>
                        {formatClock(e.start_time)} · {e.title}
                      </strong>
                      <button className="btn btn-small" onClick={() => setEvent(e)}>
                        Edit event
                      </button>
                    </div>
                  ))}
                {event?.event_date === date ? (
                  <EventEditor
                    key={event.id}
                    initial={event}
                    finish={(saved) => {
                      if (saved !== undefined)
                        setEvents((rows) =>
                          [...rows.filter((e) => e.id !== event.id), ...(saved ? [saved] : [])].sort((a, b) =>
                            a.start_time.localeCompare(b.start_time),
                          ),
                        );
                      setEvent(null);
                    }}
                  />
                ) : (
                  !event && (
                    <button
                      type="button"
                      className="link-button small"
                      onClick={() =>
                        setEvent({
                          id: "",
                          title: "",
                          start_time: "",
                          event_date: date,
                          publish: false,
                          reminder: null,
                        })
                      }
                    >
                      + Add event
                    </button>
                  )
                )}
                {rest ? (
                  <div className="schedule-item">
                    <span className="small rest-label">Rest day</span>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="link-button small"
                        onClick={() =>
                          act(async () => {
                            await unmarkRestDay(date);
                            setSchedule(
                              (cur) =>
                                cur && { ...cur, restDays: cur.restDays.filter((r) => r.rest_date !== date) },
                            );
                          })
                        }
                      >
                        Undo
                      </button>
                    </div>
                  </div>
                ) : (
                  items.length === 0 &&
                  skipped.length === 0 && (
                    <div className="schedule-item">
                      {!events.some((e) => e.event_date === date) && (
                        <span className="muted small">Nothing planned</span>
                      )}
                      <div className="row-actions plan-day-actions">
                        {!editing && (
                          <button
                            type="button"
                            className="btn btn-small"
                            aria-label={`Add workout for ${label}`}
                            onClick={() => {
                              setPlanDate(date);
                              setEditing("new");
                            }}
                          >
                            + Add workout
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() =>
                            act(async () => {
                              const r = await markRestDay(date);
                              setSchedule((cur) => cur && { ...cur, restDays: [...cur.restDays, r] });
                            })
                          }
                        >
                          Rest day
                        </button>
                      </div>
                    </div>
                  )
                )}
                {items.map(({ plan, status }) => (
                  <div
                    key={plan.id}
                    id={date === targetDay ? "reminder-" + plan.id : undefined}
                    className="schedule-item"
                    style={
                      date === targetDay && plan.id === target.get("plan")
                        ? { outline: "2px solid var(--color-accent)", borderRadius: 12, padding: 8 }
                        : undefined
                    }
                  >
                    <div className="schedule-info">
                      <span>
                        {planTime(plan) && <span className="plan-time">{formatClock(planTime(plan)!)}</span>}
                        <strong>{planLabel(plan)}</strong>
                        {plan.duration_minutes && ` · ${formatDuration(plan.duration_minutes)}`}
                        {plan.distance && ` · ${plan.distance} ${plan.distance_unit}`}
                        {plan.note && ` · ${plan.note}`}
                      </span>
                      <span className="muted small">
                        {plan.weekdays ? describeRepeat(plan) : "One time"}
                        {!planTime(plan) && " · Any time"}
                      </span>
                    </div>
                    <span className={`status-pill ${STATUS[status].pill}`}>{STATUS[status].text}</span>
                    <div className="row-actions">
                      {status === "planned" && date === today && !plan.started_dates?.includes(date) && (
                        <button
                          className="btn btn-small btn-primary"
                          disabled={starting||!!active||!ready}
                          onClick={() =>
                            act(async () => {
                              setStarting(true);
                              try {
                                const updated = await setOccurrence(plan.id, date, "start");
                                replacePlan(updated);
                                start({...emptyWorkout(date),activity:plan.activity,
                                  setting:plan.setting??null,duration_minutes:plan.duration_minutes??30,
                                  distance:plan.distance??null,distance_unit:plan.distance_unit??null,notes:plan.note},
                                  plan.duration_minutes,plan.id);
                              } finally {
                                setStarting(false);
                              }
                            })
                          }
                        >
                          Start workout
                        </button>
                      )}
                      {status === "planned" && plan.started_dates?.includes(date) && (
                        <small>Started · alerts paused</small>
                      )}
                      {plan.weekdays && plan.start_time && status === "planned" && (
                        <button className="btn btn-small" onClick={() => setOverride(plan.id + date)}>
                          Reminders{plan.reminder_dates?.[date] ? " · custom" : ""}
                        </button>
                      )}
                      {status !== "done" && date <= today && (
                        <button
                          type="button"
                          className="btn btn-small btn-primary"
                          onClick={() => onLog(plan, date)}
                        >
                          Log it
                        </button>
                      )}
                      {status !== "done" && plan.weekdays && (
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() =>
                            act(async () => {
                              const s = await skipPlan(plan.id, date);
                              setSchedule((cur) => cur && { ...cur, skips: [...cur.skips, s] });
                            })
                          }
                        >
                          Skip
                        </button>
                      )}
                      <button type="button" className="btn btn-small" onClick={() => setEditing(plan.id)}>
                        Edit
                      </button>
                    </div>
                    {override === plan.id + date && (
                      <DateReminder
                        plan={plan}
                        date={date}
                        finish={(saved) => {
                          if (saved) replacePlan(saved);
                          setOverride("");
                        }}
                      />
                    )}
                  </div>
                ))}
                {skipped.map((plan) => (
                  <div key={plan.id} className="schedule-item skipped">
                    <span className="muted small">{planLabel(plan)} skipped</span>
                    <button
                      type="button"
                      className="link-button small"
                      onClick={() =>
                        act(async () => {
                          await unskipPlan(plan.id, date);
                          setSchedule(
                            (cur) =>
                              cur && {
                                ...cur,
                                skips: cur.skips.filter((s) => !(s.plan_id === plan.id && s.skip_date === date)),
                              },
                          );
                        })
                      }
                    >
                      Undo
                    </button>
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
