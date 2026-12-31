"use client";
// Today page: workouts planned for the selected day and whether they're done.
// Hidden when nothing is planned. "Log it" opens the pre-filled log form.

import { useEffect, useState } from "react";
import {useStartWorkout} from "../workouts/LiveWorkout";
import {emptyWorkout} from "@/lib/workouts";
import {setOccurrence} from "@/lib/data/schedule";
import Link from "next/link";
import Card from "@/components/Card";
import { loadSchedule, scheduleError, type Schedule } from "@/lib/data/schedule";
import { formatClock, occurrencesOn, planTime } from "@/lib/schedule";
import { todayKey } from "@/lib/dates";
import { activityInfo, formatDuration } from "@/lib/workouts";
import type { Workout } from "@/lib/types";

export default function ScheduledWorkoutsCard({ date, workouts }: { date: string; workouts: Workout[] }) {
  const {ready,active,start}=useStartWorkout();
  const [starting,setStarting]=useState(false);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    loadSchedule()
      .then(setSchedule)
      .catch((err: Error) => setError(scheduleError(err)));
  }, []);

  if (error) return <p className="muted small">{error}</p>;
  if (!schedule) return null;

  const items = occurrencesOn(schedule.plans, schedule.skips, workouts, date, todayKey());
  if (items.length === 0) return null;

  return (
    <Card title={items.length === 1 ? "Scheduled workout" : "Scheduled workouts"}>
      <ul className="schedule-items">
        {items.map(({ plan, status }) => {
          const params = new URLSearchParams({ log: plan.activity, date });
          if (plan.duration_minutes) params.set("duration", String(plan.duration_minutes));
          if (plan.setting) params.set("setting", plan.setting);
          if (plan.note) params.set("note", plan.note);
          return (
            <li key={plan.id} className="schedule-item">
              <div className="schedule-info">
                <span>
                  {planTime(plan) && <span className="plan-time">{formatClock(planTime(plan)!)}</span>}
                  <strong>{activityInfo(plan.activity).label}</strong>
                  {plan.duration_minutes && ` · ${formatDuration(plan.duration_minutes)}`}
                  {plan.note && ` · ${plan.note}`}
                </span>
              </div>
              {status === "done" ? (
                <span className="status-pill pill-done">Done</span>
              ) : (
                <>
                  {status === "missed" && <span className="status-pill pill-over_limit">Missed</span>}
                  {date===todayKey() && !active && <button className="btn btn-small" disabled={!ready||starting}
                    onClick={async()=>{
                      setStarting(true);
                      try {
                        await setOccurrence(plan.id,date,"start");
                        start({...emptyWorkout(date),activity:plan.activity,setting:plan.setting??null,
                          duration_minutes:plan.duration_minutes??30,distance:plan.distance??null,
                          distance_unit:plan.distance_unit??null,notes:plan.note},plan.duration_minutes,plan.id);
                      } catch(err){setError(scheduleError(err as Error));}
                      finally {setStarting(false);}
                    }}>Start</button>}
                  <Link href={`/workouts?${params}`} className="btn btn-small btn-primary">
                    Log it
                  </Link>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <p className="muted small">
        <Link href="/workouts" className="link-button">
          Open schedule
        </Link>
      </p>
    </Card>
  );
}
