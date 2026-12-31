import { supabase } from "./supabase";

export const categories = {
  journal: "Journal entries", workout: "Active workouts", plan: "Workout plans",
  food: "Food logs", recipe: "Recipes", meal: "Saved meals",
  habit: "Habits", challenge: "Challenges", checkin: "End-of-day check-ins",
};
export type Category = keyof typeof categories;
export type Content = {
  category: Category;
  title: string;
  updated: string;
  fields: Record<string, unknown>;
};
export type Row = { id: string; revision: string; content: Content | null };
export type Entry = Row & { base: string | null; conflict?: Row };
export function draftId(category: Category, key?: string) {
  if (category === "journal" || category === "checkin") {
    if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) throw Error("A local date is required");
  }
  return category + ":" + (key || crypto.randomUUID());
}

// A synced row has base === revision. Null content clears private fields while
// keeping a revision so a stale device cannot silently revive a discarded draft.
const synced = (row: Row): Entry => ({ ...row, base: row.revision });
export function reconcile(local: Entry, cloud: Row): Entry {
  if (local.revision === cloud.revision || local.base === local.revision) return synced(cloud);
  if (local.base === cloud.revision) return local;
  return { ...local, conflict: cloud };
}

export class DraftStore {
  constructor(readonly user: string, readonly changed: () => void) {}
  private prefix = "";
  entries = new Map<string, Entry>();
  status = "Checking account…";
  private timer?: number;
  private busy = false;
  private again = false;
  private stopped = false;

  start() {
    this.stopped = false;
    this.prefix = "momentm.drafts.v1." + this.user + ".";
    try {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(this.prefix)) continue;
        const row: Entry = JSON.parse(localStorage.getItem(key)!);
        if (key === this.prefix + row.id) this.entries.set(row.id, row);
      }
      this.changed();
      void this.sync();
    } catch { this.fail(); }
  }
  stop() { this.stopped = true; clearTimeout(this.timer); }
  private fail() {
    this.status = "Device storage unavailable. Keep this page open and retry.";
    this.changed();
  }
  // Adopt edits persisted by another tab before the next cloud comparison.
  refreshTab = (event: StorageEvent) => {
    if (!event.key?.startsWith(this.prefix) || this.stopped) return;
    try {
      const id = event.key.slice(this.prefix.length);
      const value = localStorage.getItem(event.key);
      if (!value) {
        this.entries.delete(id);
        void this.sync();
      } else {
        const row: Entry = JSON.parse(value);
        if (row.id !== id) return;
        this.entries.set(id,row);
        if (row.base !== row.revision && !row.conflict) this.schedule();
      }
      this.changed();
    } catch { this.fail(); }
  };
  private put(row: Entry) {
    const key = this.prefix + row.id;
    const stored = localStorage.getItem(key);
    const prev = this.entries.get(row.id);
    if (stored && JSON.parse(stored).revision !== prev?.revision)
      throw new Error("Draft changed in another tab");
    if (!stored && prev?.content)
      throw new Error("Draft removed in another tab");
    if (!row.content && row.base === row.revision) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(row));
    this.entries.set(row.id, row);
    this.changed();
  }
  // Persist every edit immediately. Only account writes are debounced.
  save(id: string, content: Content | null, expected: string | null) {
    const prev = this.entries.get(id);
    if ((prev?.content ? prev.revision : null) !== expected || prev?.conflict) return false;
    try {
      this.put({id, content, revision: crypto.randomUUID(), base: prev?.base ?? null});
      this.schedule();
      return true;
    } catch { this.fail(); return false; }
  }
  resolve(entry: Entry, choice: "device" | "account") {
    if (!entry.conflict || this.entries.get(entry.id) !== entry) return;
    try {
      this.put(choice === "account" ? synced(entry.conflict) :
        {id:entry.id, content:entry.content, revision:crypto.randomUUID(), base:entry.conflict.revision});
      this.schedule();
    } catch { this.fail(); }
  }
  private schedule() {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(this.sync, 750);
  }
  sync = async () => {
    if (this.stopped || !supabase) return;
    if (document.hidden && ![...this.entries.values()].some(e => e.base !== e.revision)) return;
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try {
      const result = await supabase.from("entry_drafts").select("id,revision,content").eq("user_id",this.user);
      if (result.error) throw result.error;
      if (this.stopped) return;
      for (const cloud of result.data as Row[]) {
        const prev = this.entries.get(cloud.id);
        if (!prev && !cloud.content) {
          this.entries.set(cloud.id, synced(cloud));
          continue;
        }
        if (prev?.revision === cloud.revision && prev.base === cloud.revision) continue;
        const next = prev ? reconcile(prev,cloud) : synced(cloud);
        if (next !== prev) this.put(next);
      }
      for (const item of this.entries.values()) {
        if (this.stopped) return;
        const {id,base,revision,content,conflict} = item;
        if (base === revision || conflict) continue;
        const table = supabase.from("entry_drafts");
        const write = base === null
          ? table.insert({id,user_id:this.user,revision,content})
          : table.update({revision,content}).eq("user_id",this.user).eq("id",id).eq("revision",base);
        const {data,error} = await write.select("revision").maybeSingle();
        if (error && error.code !== "23505") throw error;
        if (!data) { this.again = true; continue; }
        const latest = this.entries.get(id)!;
        if (!this.stopped && latest && latest.base===base && !latest.conflict)
          this.put({...latest,base:revision});
      }
      this.status = "Account connected";
    } catch (error) {
      this.status = !navigator.onLine ? "Offline · Sync will resume when connected" :
        (error as {code?:string})?.code === "PGRST205" ? "Account sync needs setup" :
        "Couldn’t sync drafts. Retry when connected.";
    } finally {
      this.busy = false;
      if (!this.stopped) {
        this.changed();
        if (this.again) { this.again = false; this.schedule(); }
      }
    }
  };
}
