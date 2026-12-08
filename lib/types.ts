// Shared data shapes. These mirror the tables in supabase/schema.sql,
// so the rest of the app has one consistent definition of each record.

export type TrackingType = "checkbox" | "numeric";
export type GoalDirection = "at_least" | "at_most";
export type Frequency = "daily" | "weekly";

/** A habit row as stored in the database. */
export type Habit = {
  id: string;
  user_id: string;
  name: string;
  category: string;
  tracking_type: TrackingType;
  goal_direction: GoalDirection;
  target: number;
  unit: string | null;
  frequency: Frequency;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

/** The fields a user fills in when creating or editing a habit. */
export type HabitInput = Pick<
  Habit,
  "name" | "category" | "tracking_type" | "goal_direction" | "target" | "unit" | "frequency"
>;
