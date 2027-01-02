// All database reads/writes for workouts. Row Level Security limits each user
// to their own rows; user_id is filled in by the database.

import { supabase } from "@/lib/supabase";
import type { Workout, WorkoutInput } from "@/lib/types";
import { normalizeWorkout } from "@/lib/workouts";

// Postgres "numeric" can arrive as a string; make sure math works on numbers.
const toWorkout = (row: Workout): Workout => ({
  ...row,
  distance: row.distance === null ? null : Number(row.distance),
  favorite: row.favorite === true,
});

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

/** All workouts, newest first. */
export async function listWorkouts(): Promise<Workout[]> {
  const rows:Workout[]=[];
  for(let offset=0;;offset+=500){
    const { data,error }=await db().from("workouts").select("*")
      .order("workout_date",{ascending:false}).order("created_at",{ascending:false})
      .order("id").range(offset,offset+499);
    if(error)throw Error(error.message);
    rows.push(...(data as Workout[]).map(toWorkout));
    if(data.length<500)return rows;
  }
}

export async function createWorkout(input: WorkoutInput, recordId?:string): Promise<Workout> {
  const { data, error } = await db()
    .from("workouts")
    .insert({...normalizeWorkout(input),id:recordId})
    .select()
    .single();
  if (error) throw new Error(error.message);
  if(typeof window!=="undefined")window.dispatchEvent(new Event("momentm:activity"));
  return toWorkout(data as Workout);
}

export async function updateWorkout(id: string, input: WorkoutInput): Promise<Workout> {
  const { data, error } = await db()
    .from("workouts")
    .update(normalizeWorkout(input))
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  if(typeof window!=="undefined")window.dispatchEvent(new Event("momentm:activity"));
  return toWorkout(data as Workout);
}

export async function deleteWorkout(id: string): Promise<void> {
  const { error } = await db().from("workouts").delete().eq("id", id);
  if (error) throw new Error(error.message);
  if(typeof window!=="undefined")window.dispatchEvent(new Event("momentm:activity"));
}

/** Star or unstar a workout (Favorites). */
export async function setFavorite(id: string, favorite: boolean): Promise<Workout> {
  const { data, error } = await db()
    .from("workouts")
    .update({ favorite })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return toWorkout(data as Workout);
}
