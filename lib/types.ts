// Shared data shapes. These mirror the tables in supabase/schema.sql,
// so the rest of the app has one consistent definition of each record.

export type TrackingType = "checkbox" | "numeric";
export type GoalDirection = "at_least" | "at_most";
export type Frequency = "daily" | "weekly";

/** A habit's earlier goal: it applied to every day up to and including `until`. */
export type GoalChange = { until: string; target: number; goal_direction: GoalDirection };

/** A habit row as stored in the database. */
export type Habit = {
  reminders?:import("./habitReminders").HabitReminder|null;
  reminder_test?:string|null;
  id: string;
  user_id: string;
  name: string;
  category: string;
  tracking_type: TrackingType;
  goal_direction: GoalDirection;
  target: number;
  unit: string | null;
  frequency: Frequency;
  /** Activities whose workouts count toward this habit ("any" = all); null = off. */
  workout_activities: string[] | null;
  /** Earlier goals, each used for days up to and including `until` (oldest first). */
  goal_history: GoalChange[];
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

/** One day's entry for one habit (see habit_logs in schema.sql). */
export type HabitLog = {
  id: string;
  user_id: string;
  habit_id: string;
  log_date: string; // "YYYY-MM-DD", the user's local calendar date
  value: number; // checkbox: 1 = done; numeric: the day's total
  created_at: string;
  updated_at: string;
};

/** The fields a user fills in when creating or editing a habit. */
export type HabitInput = Pick<
  Habit,
  | "reminders" | "reminder_test"
  | "name"
  | "category"
  | "tracking_type"
  | "goal_direction"
  | "target"
  | "unit"
  | "frequency"
  | "workout_activities"
>;

export type Activity = "swim" | "walk" | "run" | "cycle" | "strength";
export type DistanceUnit = "mi" | "km" | "yd" | "m";
export type Setting = "indoor" | "outdoor";

/** A manually logged workout (see workouts in schema.sql). */
export type SetGroup={name:string;sets:number;reps:number;weight:number;unit:"lb"|"kg";seconds?:number};
export type Workout = {
  completed_sets?:SetGroup[];
  id: string;
  user_id: string;
  workout_date: string; // "YYYY-MM-DD", local date
  activity: Activity;
  duration_minutes: number;
  distance: number | null;
  distance_unit: DistanceUnit | null;
  setting: Setting | null;
  difficulty: number | null; // 1–5
  enjoyment: number | null; // 1–5
  notes: string | null;
  /** Starred: shown in Favorites with "Log again". */
  favorite: boolean;
  created_at: string;
  updated_at: string;
};

/** The fields a user fills in when logging or editing a workout. */
export type WorkoutInput = Omit<Workout, "id" | "user_id" | "created_at" | "updated_at" | "favorite">;

export type ChallengeMode = "hardcore" | "flexible";
export type ChallengeStatus = "active" | "completed" | "failed" | "ended";

/** One challenge attempt (see challenges in schema.sql). */
export type Challenge = {
  id: string;
  user_id: string;
  name: string;
  length_days: number;
  mode: ChallengeMode;
  cheat_days_allowed: number;
  start_date: string; // "YYYY-MM-DD"
  status: ChallengeStatus;
  ended_on: string | null;
  created_at: string;
  updated_at: string;
};

/** One item on a challenge's daily checklist. habit_id links it to a habit. */
export type ChallengeWorkoutRule={frequency:"daily"|"weekly";minutes:number;days:number;distinctDays:boolean};
export type RequirementSettings={label:string;habit_id:string|null;target:number|null;workout_rule?:ChallengeWorkoutRule|null};
export type ChallengeRequirement = {
  workout_rule?:ChallengeWorkoutRule|null;
  previous_rules?:(RequirementSettings & {until:string})[];
  rule_version?:number;
  id: string;
  challenge_id: string;
  label: string;
  habit_id: string | null;
  /** Challenge goal for a linked amount habit; null = use the habit's own target. */
  target: number | null;
  sort_order: number;
};

/** Check-off of an unlinked requirement on a day. */
export type ChallengeCheck = { id: string; requirement_id: string; check_date: string };

/** A flexible-mode day excused entirely. */
export type ChallengeCheatDay = { id: string; challenge_id: string; day_date: string };

export type SkillLevel = "beginner" | "intermediate" | "advanced";
export type EquipmentAccess = "bodyweight" | "dumbbells" | "gym";

/** Fitness profile and preferences (one per user; see profiles in schema.sql). */
export type Profile = {
  display_name: string | null;
  strength_level: SkillLevel;
  swim_level: SkillLevel;
  equipment: EquipmentAccess;
  avoid: string[];
  distance_unit: "mi" | "km";
  pool_unit: "yd" | "m";
  height_cm: number | null;
  weight_kg: number | null;
};

/** One day's journal entry (see journal_entries in schema.sql). */
export type JournalEntry = {
  id: string;
  entry_date: string; // "YYYY-MM-DD"
  body: string;
  mood: number | null; // 1–5
  created_at: string;
  updated_at: string;
};

/** A planned workout: one-time (plan_date) or repeating (weekdays, 0 = Mon). */
export type PlannedWorkout = {
  reminder?:import("./notifications").Timing|null;
  reminder_dates?:Record<string,import("./notifications").Timing>;
  started_dates?:string[];
  distance?:number|null;
  distance_unit?:DistanceUnit|null;
  setting?: Setting | null;
  id: string;
  activity: Activity;
  duration_minutes: number | null;
  note: string | null;
  plan_date: string | null;
  weekdays: number[] | null;
  start_date: string;
  start_time: string | null; // "18:30" (database gives "18:30:00"); older plans have none
  created_at: string;
  updated_at: string;
};
export type PlannedWorkoutInput = Pick<
  PlannedWorkout,
  "reminder" | "distance" | "distance_unit" | "activity" | "setting" | "duration_minutes" | "note" | "plan_date" | "weekdays" | "start_date" | "start_time"
>;
export type PlanSkip = { id: string; plan_id: string; skip_date: string };

/** A day marked as a rest day on the workout schedule. */
export type RestDay = { id: string; rest_date: string };

/** A pause in a challenge: start_date up to (not including) end_date; end_date null = still paused. */
export type ChallengePause = { id: string; challenge_id: string; start_date: string; end_date: string | null };

/** One requirement excused on one day (counts as met). */
export type ChallengeExemption = { id: string; requirement_id: string; exempt_date: string };

/** The day was reviewed (end-of-day review) at reviewed_at. */
export type DayReview = { id: string; review_date: string; reviewed_at: string };

/** One day's weigh-in (see weigh_ins in schema.sql). Stored in kg. */
export type WeighIn = { id: string; weigh_date: string; weight_kg: number };
