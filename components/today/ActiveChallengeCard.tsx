"use client";
// Today page card for the running challenge (shown only when the selected day
// is part of it). The Today page passes in the challenge, habits, and logs, so
// logging a linked habit above updates this card right away.

import Link from "next/link";
import Card from "@/components/Card";
import ChallengeChecklist from "@/components/challenge/ChallengeChecklist";
import { setCheck, type ActiveChallenge } from "@/lib/data/challenges";
import { dayComplete, dayNumber, endDate } from "@/lib/challenges";
import type { Credit } from "@/lib/workoutCredit";
import type { Habit, HabitLog } from "@/lib/types";

export default function ActiveChallengeCard({
  date,
  active,
  onActiveChange,
  habits,
  logs,
  credit,
}: {
  credit: Credit;
  date: string;
  active: ActiveChallenge;
  onActiveChange: (next: ActiveChallenge) => void;
  habits: Habit[];
  logs: HabitLog[];
}) {
  const { challenge } = active;
  if (date < challenge.start_date || date > endDate(challenge)) return null;

  const data = { ...active, habits, logs, credit };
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
    <Card title={`${challenge.name}: Day ${dayNumber(challenge, date)} of ${challenge.length_days}`}>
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
