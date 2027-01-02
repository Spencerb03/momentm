"use client";
// Today page card for the running challenge (shown only when the selected day
// is part of it). The Today page passes in the challenge, habits, and logs, so
// logging a linked habit above updates this card right away.

import Link from "next/link";
import Card from "@/components/Card";
import ChallengeChecklist from "@/components/challenge/ChallengeChecklist";
import { setCheck, type ActiveChallenge } from "@/lib/data/challenges";
import { dayComplete, dayNumber, endDate, isPausedOn } from "@/lib/challenges";
import type { Credit } from "@/lib/workoutCredit";
import type { Habit, HabitLog, Workout } from "@/lib/types";

export default function ActiveChallengeCard({
  date,
  active,
  onActiveChange,
  habits,
  logs,
  workouts,
  credit,
}: {
  workouts:Workout[];
  credit: Credit;
  date: string;
  active: ActiveChallenge;
  onActiveChange: (next: ActiveChallenge) => void;
  habits: Habit[];
  logs: HabitLog[];
}) {
  const { challenge } = active;
  const pauses = active.pauses;
  if (date < challenge.start_date || date > endDate(challenge, pauses)) return null;
  const title = `${challenge.name}: Day ${dayNumber(challenge, date, pauses)} of ${challenge.length_days}`;

  if (isPausedOn(date, pauses)) {
    return (
      <Card title={title}>
        <p className="muted small">
          Paused on this day, so it doesn&apos;t count.{" "}
          <Link href="/challenge" className="link-button">
            Open challenge
          </Link>
        </p>
      </Card>
    );
  }

  const data = { ...active, habits, logs, credit, workouts };
  const done = active.requirements.filter((r) => dayComplete(challenge, date, { ...data, requirements: [r] })).length;
  const complete = dayComplete(challenge, date, data);

  async function onCheck(requirementId: string, on: boolean) {
    await setCheck(requirementId, date, on);
    onActiveChange({
      ...active,
      checks: on
        ? [...active.checks, { id: `${requirementId}-${date}`, requirement_id: requirementId, check_date: date }]
        : active.checks.filter((c) => !(c.requirement_id === requirementId && c.check_date === date)),
    });
  }

  return (
    <Card title={title}>
      <p className="muted small">
        {complete ? "All requirements done for this day." : `${done} of ${active.requirements.length} requirements done.`}{" "}
        <Link href="/challenge" className="link-button">
          Open challenge
        </Link>
      </p>
      <ChallengeChecklist date={date} data={data} compact onCheck={onCheck} />
    </Card>
  );
}
