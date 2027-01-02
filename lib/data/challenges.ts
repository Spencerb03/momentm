import {awardsChanged} from "./awards";
// Database reads/writes for challenges. Row Level Security keeps everything
// scoped to the signed-in user.

import { supabase } from "@/lib/supabase";
import type {
  Challenge,
  ChallengeCheatDay,
  ChallengeCheck,
  ChallengeExemption,
  ChallengePause,
  ChallengeRequirement,
  ChallengeStatus,
  RequirementSettings,
} from "@/lib/types";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/** All challenges, newest first (the active one, if any, plus history). */
export async function listChallenges(): Promise<Challenge[]> {
  return check(
    await db().from("challenges").select("*").order("created_at", { ascending: false }),
  );
}

export async function listRequirements(challengeId: string): Promise<ChallengeRequirement[]> {
  const rows: ChallengeRequirement[] = check(
    await db()
      .from("challenge_requirements")
      .select("*")
      .eq("challenge_id", challengeId)
      .order("sort_order", { ascending: true }),
  );
  // Postgres "numeric" can arrive as a string.
  return rows.map((r) => ({ ...r, target: r.target === null || r.target === undefined ? null : Number(r.target) }));
}

export async function editRequirement(row:ChallengeRequirement,next:RequirementSettings,start:string){
  if(row.previous_rules?.some(h=>h.until>start))throw Error("Check your local date before replacing a later rule.");
  const history=(row.previous_rules??[]).filter(h=>h.until<start);
  if(!row.previous_rules?.some(h=>h.until===start)){
    history.push({until:start,label:row.label,habit_id:row.habit_id,target:row.target,workout_rule:row.workout_rule??null});
  }else history.push(row.previous_rules.find(h=>h.until===start)!);
  const version=row.rule_version??0;
  const {data,error}=await db().from("challenge_requirements")
    .update({...next,previous_rules:history,rule_version:version+1})
    .eq("id",row.id).eq("rule_version",version).select("id").maybeSingle();
  if(error)throw Error(error.message);
  if(!data)throw Error("This challenge changed elsewhere. Reload before editing.");
  awardsChanged();
}

export async function listChecks(requirementIds: string[]): Promise<ChallengeCheck[]> {
  if (requirementIds.length === 0) return [];
  return check(
    await db().from("challenge_checks").select("*").in("requirement_id", requirementIds),
  );
}

export async function listCheatDays(challengeId: string): Promise<ChallengeCheatDay[]> {
  return check(
    await db().from("challenge_cheat_days").select("*").eq("challenge_id", challengeId),
  );
}

export type NewChallenge = Pick<
  Challenge,
  "name" | "length_days" | "mode" | "cheat_days_allowed" | "start_date"
>;
export type NewRequirement = RequirementSettings;

/** Creates a challenge and its checklist. Fails if one is already active. */
export async function createChallenge(
  input: NewChallenge,
  requirements: NewRequirement[],
  id?:string,
): Promise<Challenge> {
  const challenge: Challenge = check(
    await db().from("challenges").insert({...input,...(id?{id}:{})}).select().single(),
  );
  const rows = requirements.map((r, i) => ({
    challenge_id: challenge.id,
    label: r.label.trim(),
    habit_id: r.habit_id,
    target: r.target,
    sort_order: i,
    ...(r.workout_rule?{workout_rule:r.workout_rule}:{}),
  }));
  const { error } = await db().from("challenge_requirements").insert(rows);
  if (error) {
    // Don't leave a half-created challenge behind.
    await db().from("challenges").delete().eq("id", challenge.id);
    throw new Error(error.message);
  }
  if(typeof window!=="undefined")window.dispatchEvent(new Event("momentm:activity"));
  return challenge;
}

export async function setChallengeStatus(
  id: string,
  status: ChallengeStatus,
  endedOn: string,
): Promise<void> {
  check(await db().from("challenges").update({ status, ended_on: endedOn }).eq("id", id));
  awardsChanged();
}

export async function setCheck(requirementId: string, date: string, on: boolean): Promise<void> {
  if (on) {
    check(
      await db()
        .from("challenge_checks")
        .upsert({ requirement_id: requirementId, check_date: date }, { onConflict: "requirement_id,check_date" }),
    );
  } else {
    check(
      await db()
        .from("challenge_checks")
        .delete()
        .eq("requirement_id", requirementId)
        .eq("check_date", date),
    );
  }
  awardsChanged();
}

export async function setCheatDay(challengeId: string, date: string, on: boolean): Promise<void> {
  if (on) {
    check(
      await db()
        .from("challenge_cheat_days")
        .upsert({ challenge_id: challengeId, day_date: date }, { onConflict: "challenge_id,day_date" }),
    );
  } else {
    check(
      await db()
        .from("challenge_cheat_days")
        .delete()
        .eq("challenge_id", challengeId)
        .eq("day_date", date),
    );
  }
  awardsChanged();
}

export type ActiveChallenge = {
  challenge: Challenge;
  requirements: ChallengeRequirement[];
  checks: ChallengeCheck[];
  cheatDays: ChallengeCheatDay[];
  pauses: ChallengePause[];
  exemptions: ChallengeExemption[];
};

/** The running challenge with its checklist, check-offs, and cheat days, or null. */
export async function loadActiveChallenge(): Promise<ActiveChallenge | null> {
  const challenge: Challenge | null = check(
    await db().from("challenges").select("*").eq("status", "active").maybeSingle(),
  );
  if (!challenge) return null;
  const [requirements, cheatDays, pauses] = await Promise.all([
    listRequirements(challenge.id),
    listCheatDays(challenge.id),
    listPauses(challenge.id),
  ]);
  const ids = requirements.map((r) => r.id);
  const [checks, exemptions] = await Promise.all([listChecks(ids), listExemptions(ids)]);
  return { challenge, requirements, checks, cheatDays, pauses, exemptions };
}

/** Friendlier message when the challenge tables haven't been created yet. */
export function challengeError(err: Error): string {
  if (err.message.includes("Could not find the table") || err.message.includes("does not exist"))
    return "The challenge tables don't exist yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return err.message;
}

/** Pauses for one challenge, or for all challenges (history) when no id is given. */
export async function listPauses(challengeId?: string): Promise<ChallengePause[]> {
  let q = db().from("challenge_pauses").select("*").order("start_date", { ascending: true });
  if (challengeId) q = q.eq("challenge_id", challengeId);
  const { data, error } = await q;
  if (error) {
    // Before the pause table exists, behave as if there are no pauses.
    if (error.message.includes("challenge_pauses")) return [];
    throw new Error(error.message);
  }
  return data as ChallengePause[];
}

export async function pauseChallenge(challengeId: string, date: string): Promise<ChallengePause> {
  const saved=check<ChallengePause>(
    await db().from("challenge_pauses").insert({ challenge_id: challengeId, start_date: date }).select().single(),
  );
  awardsChanged();
  return saved;
}

/** Ends a pause. Resuming on the day it started removes it (no days were paused). */
export async function resumeChallenge(pause: ChallengePause, date: string): Promise<void> {
  if (date <= pause.start_date) {
    check(await db().from("challenge_pauses").delete().eq("id", pause.id));
  } else {
    check(await db().from("challenge_pauses").update({ end_date: date }).eq("id", pause.id));
  }
  awardsChanged();
}

export async function listExemptions(requirementIds: string[]): Promise<ChallengeExemption[]> {
  if (requirementIds.length === 0) return [];
  const { data, error } = await db()
    .from("challenge_exemptions")
    .select("*")
    .in("requirement_id", requirementIds);
  if (error) {
    // Before the exemptions table exists, behave as if there are none.
    if (error.message.includes("challenge_exemptions")) return [];
    throw new Error(error.message);
  }
  return data as ChallengeExemption[];
}

/** Excuse (on = true) or un-excuse one requirement on one day. */
export async function setExemption(requirementId: string, date: string, on: boolean): Promise<ChallengeExemption | null> {
  if (on) {
    const saved=check(
      await db()
        .from("challenge_exemptions")
        .upsert({ requirement_id: requirementId, exempt_date: date }, { onConflict: "requirement_id,exempt_date" })
        .select()
        .single(),
    );
    awardsChanged();
    return saved;
  }
  check(
    await db().from("challenge_exemptions").delete().eq("requirement_id", requirementId).eq("exempt_date", date),
  );
  awardsChanged();
  return null;
}
