import {awardsChanged} from "./awards";
// Database reads/writes for end-of-day reviews.

import { supabase } from "@/lib/supabase";
import type { DayReview } from "@/lib/types";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function getReview(date: string): Promise<DayReview | null> {
  const { data, error } = await db().from("day_reviews").select("*").eq("review_date", date).maybeSingle();
  if (error) throw new Error(error.message);
  return data as DayReview | null;
}

export async function finishDay(date: string): Promise<DayReview> {
  const { data, error } = await db()
    .from("day_reviews")
    .upsert({ review_date: date, reviewed_at: new Date().toISOString() }, { onConflict: "user_id,review_date" })
    .select()
    .single();
  if (error) throw new Error(error.message);
  awardsChanged();
  return data as DayReview;
}

export async function reopenDay(date: string): Promise<void> {
  const { error } = await db().from("day_reviews").delete().eq("review_date", date);
  if (error) throw new Error(error.message);
  awardsChanged();
}

export function reviewError(err: Error): string {
  if (err.message.includes("day_reviews"))
    return "The review table doesn't exist yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return err.message;
}
