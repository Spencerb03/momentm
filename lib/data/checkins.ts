import {awardsChanged} from "./awards";
import { supabase } from "@/lib/supabase";
import { decision, type Checkin } from "@/lib/checkins";

// Never upsert a delayed edit. The unique day constraint guards concurrent
// inserts, and updated_at guards an edit even after the initial read.
export async function syncCheckin(item: Checkin) {
  if (!supabase) throw Error("Sign in to sync.");
  const { data: row, error } = await supabase.from("habit_logs").select("*")
    .eq("user_id",item.user).eq("habit_id",item.habit).eq("log_date",item.date).maybeSingle();
  if (error) throw error;
  const action = decision(item,row);
  if (action === "done") return true;
  if (action === "conflict") return false;
  const logs = supabase.from("habit_logs");
  const write = action === "insert"
    ? logs.insert({user_id:item.user,habit_id:item.habit,log_date:item.date,value:item.value})
    : logs.update({value:item.value}).eq("user_id",item.user).eq("id",row.id).eq("updated_at",row.updated_at);
  const result = await write.select("id").maybeSingle();
  if (result.error?.code === "23505") return false;
  if (result.error) throw result.error;
  awardsChanged();
  return !!result.data;
}
