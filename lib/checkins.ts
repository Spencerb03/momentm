import type { HabitLog } from "./types";

export type Checkin = {
  user: string; habit: string; date: string; value: number; name: string;
  base: { id: string; updated_at: string } | null;
};

export function decision(item: Checkin, row: HabitLog | null) {
  if (!row) return item.base ? "conflict" : "insert";
  if (row.user_id !== item.user || row.habit_id !== item.habit || row.log_date !== item.date)
    return "conflict";
  if (Number(row.value) === item.value) return "done";
  return row.id === item.base?.id && row.updated_at === item.base.updated_at ? "update" : "conflict";
}

const prefix = (user:string) => "momentm.checkin.v1."+user+".";
const key = (item:Checkin) => prefix(item.user)+item.habit+"."+item.date;
export function pending(user:string):Checkin[] {
  const items:Checkin[]=[];
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith(prefix(user))) continue;
    const item = JSON.parse(localStorage.getItem(k) ?? "null");
    if (item?.user === user && key(item) === k) items.push(item);
  }
  return items;
}
export function queue(item:Checkin) {
  if(localStorage.getItem(key(item))) throw Error("This day already has a pending entry. Open Pending to review it.");
  localStorage.setItem(key(item),JSON.stringify(item));
  window.dispatchEvent(new Event("momentm:queue"));
}
export function forget(item:Checkin) {
  if(localStorage.getItem(key(item)) === JSON.stringify(item)) {
    localStorage.removeItem(key(item));
    window.dispatchEvent(new Event("momentm:refresh"));
  }
}
