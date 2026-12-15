// CSV import/export rules for Settings → Import & export (no database code).
//
// One CSV per kind of data, with simple columns that are easy to fill in
// with Excel or Google Sheets:
//   Habit check-ins: date, habit, value
//   Workouts:        date, activity, minutes, distance, distance_unit,
//                    setting, difficulty, enjoyment, notes
//   Weigh-ins:       date, weight, unit
//   Journal & mood:  date, mood, entry
//
// Each check* function turns file text into rows ready to save, plus a list
// of problems (by line number) and which days already have data, so the
// preview can say what will be overwritten before anything is saved.
// An export of the same kind uses the same columns, so it doubles as a
// template and can be imported again.

import { parseCsv, toCsv, uncell } from "./csv";
import { MAX_JOURNAL, MOODS } from "./journal";
import { showWeight, toKg, type WeightUnit } from "./weight";
import { ACTIVITIES, activityInfo, normalizeWorkout, validateWorkout } from "./workouts";
import type {
  Activity,
  DistanceUnit,
  Habit,
  HabitInput,
  HabitLog,
  JournalEntry,
  Setting,
  WeighIn,
  Workout,
  WorkoutInput,
} from "./types";

export type ImportKind = "habits" | "workouts" | "weights" | "journal";

export const IMPORT_KINDS: {
  kind: ImportKind;
  label: string;
  columns: string[];
  required: string[];
  help: string;
}[] = [
  {
    kind: "habits",
    label: "Habit check-ins",
    columns: ["date", "habit", "value"],
    required: ["date", "habit", "value"],
    help: "habit must match a habit's name. value: yes/no (or 1/0) for check-off habits, a number for amount habits.",
  },
  {
    kind: "workouts",
    label: "Workouts",
    columns: ["date", "activity", "minutes", "distance", "distance_unit", "setting", "difficulty", "enjoyment", "notes"],
    required: ["date", "activity", "minutes"],
    help: "activity: swim, walk, run, cycle, or strength. distance_unit: mi, km, yd, or m. setting: indoor or outdoor. difficulty and enjoyment: 1–5. Only date, activity, and minutes are required.",
  },
  {
    kind: "weights",
    label: "Weigh-ins",
    columns: ["date", "weight", "unit"],
    required: ["date", "weight"],
    help: "unit: lb or kg (leave empty to use your weight unit).",
  },
  {
    kind: "journal",
    label: "Journal & mood",
    columns: ["date", "mood", "entry"],
    required: ["date"],
    help: "mood: 1–5 or Rough, Low, Okay, Good, Great. Each row needs a mood, an entry, or both.",
  },
];

export const MAX_ROWS = 5000;

export type Problem = { line: number; message: string };

export type Checked<T> = {
  ready: T[];
  problems: Problem[];
  /** Days in the file that already have data (it will be replaced). */
  replacedDays: string[];
  /** Rows dropped because a later row in the file had the same day. */
  duplicates: number;
  /** A problem with the whole file (wrong columns, too many rows). */
  fileError?: string;
};

// ---------- reading the file ----------

const ALIASES: Record<string, string> = {
  day: "date",
  name: "habit",
  habit_name: "habit",
  amount: "value",
  duration: "minutes",
  duration_minutes: "minutes",
  mins: "minutes",
  unit_of_distance: "distance_unit",
  body: "entry",
  text: "entry",
  journal: "entry",
  weight_unit: "unit",
};

const headerKey = (h: string) => {
  const k = h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  return ALIASES[k] ?? k;
};

type Row = { line: number; get: (col: string) => string };

function readRows(text: string, kind: ImportKind): { rows: Row[]; fileError?: string } {
  const info = IMPORT_KINDS.find((k) => k.kind === kind)!;
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], fileError: "The file is empty." };
  const header = table[0].map(headerKey);
  const missing = info.required.filter((c) => !header.includes(c));
  if (missing.length)
    return {
      rows: [],
      fileError: `Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. The first row should be: ${info.columns.join(", ")}.`,
    };
  if (table.length - 1 > MAX_ROWS)
    return { rows: [], fileError: `That's ${table.length - 1} rows. Import up to ${MAX_ROWS} at a time.` };
  const rows = table.slice(1).map((cells, i) => ({
    line: i + 2, // line 1 is the header
    get: (col: string) => {
      const at = header.indexOf(col);
      return at === -1 ? "" : uncell((cells[at] ?? "").trim());
    },
  }));
  return { rows };
}

/** "2026-12-01", "12/1/2026", or "12/1/26" → "2026-12-01"; anything else → null. */
export function parseDate(text: string): string | null {
  const t = text.trim();
  let y: number, m: number, d: number;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (match) [y, m, d] = [+match[1], +match[2], +match[3]];
  else {
    match = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(t);
    if (!match) return null;
    [m, d, y] = [+match[1], +match[2], +match[3]];
    if (y < 100) y += 2000;
  }
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function readDate(row: Row, today: string): string {
  const raw = row.get("date");
  if (!raw) throw new Error("Date is empty.");
  const date = parseDate(raw);
  if (!date) throw new Error(`"${raw}" isn't a date. Use 2026-12-01 or 12/1/2026.`);
  if (date > today) throw new Error(`${date} is in the future.`);
  if (date < "2000-01-01") throw new Error(`${date} is too far in the past.`);
  return date;
}

/** Empty → null; otherwise must be a number (commas allowed: "1,200"). */
function readNumber(row: Row, col: string, label: string): number | null {
  const raw = row.get(col).replace(/,/g, "");
  if (raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`${label} "${row.get(col)}" isn't a number.`);
  return n;
}

function readRating(row: Row, col: "difficulty" | "enjoyment"): number | null {
  const n = readNumber(row, col, col[0].toUpperCase() + col.slice(1));
  if (n !== null && (!Number.isInteger(n) || n < 1 || n > 5))
    throw new Error(`${col[0].toUpperCase() + col.slice(1)} must be 1–5.`);
  return n;
}

/**
 * Runs `each` on every row. Rows that throw become problems; rows that share a
 * key with a later row are dropped (the later one wins).
 */
function collect<T>(
  text: string,
  kind: ImportKind,
  each: (row: Row) => T,
  keyOf: ((item: T) => string) | null,
  dayOf: (item: T) => string,
  hasData: (item: T) => boolean,
): Checked<T> {
  const { rows, fileError } = readRows(text, kind);
  if (fileError) return { ready: [], problems: [], replacedDays: [], duplicates: 0, fileError };
  const problems: Problem[] = [];
  let items: T[] = [];
  for (const row of rows) {
    try {
      items.push(each(row));
    } catch (err) {
      problems.push({ line: row.line, message: (err as Error).message });
    }
  }
  let duplicates = 0;
  if (keyOf) {
    const byKey = new Map<string, T>();
    for (const item of items) {
      if (byKey.has(keyOf(item))) duplicates++;
      byKey.delete(keyOf(item)); // keep file order for the later row
      byKey.set(keyOf(item), item);
    }
    items = [...byKey.values()];
  }
  const replacedDays = [...new Set(items.filter(hasData).map(dayOf))].sort();
  return { ready: items, problems, replacedDays, duplicates };
}

// ---------- each kind ----------

export type HabitLogRow = { habit_id: string; log_date: string; value: number };

const YES = ["1", "yes", "y", "true", "done", "x", "✓", "✔"];
const NO = ["0", "no", "n", "false", ""];

/** value 0 on a check-off habit means "not done": that day's check-in is removed. */
export function checkHabitLogs(
  text: string,
  habits: Habit[],
  existing: Pick<HabitLog, "habit_id" | "log_date">[],
  today: string,
): Checked<HabitLogRow> {
  // Active habits win over archived ones with the same name.
  const byName = new Map<string, Habit>();
  for (const h of [...habits].sort((a, b) => Number(!!b.archived_at) - Number(!!a.archived_at)))
    byName.set(h.name.trim().toLowerCase(), h);
  const have = new Set(existing.map((l) => `${l.habit_id}|${l.log_date}`));

  return collect(
    text,
    "habits",
    (row) => {
      const log_date = readDate(row, today);
      const name = row.get("habit");
      if (!name) throw new Error("Habit name is empty.");
      const habit = byName.get(name.toLowerCase());
      if (!habit) throw new Error(`No habit named "${name}". Create it on the Habits page first.`);
      const raw = row.get("value").toLowerCase();
      let value: number;
      if (habit.tracking_type === "checkbox") {
        if (YES.includes(raw)) value = 1;
        else if (NO.includes(raw)) value = 0;
        else throw new Error(`"${row.get("value")}" for ${habit.name}: use yes or no (1 or 0).`);
      } else {
        const n = readNumber(row, "value", "Value");
        if (n === null) throw new Error(`Value for ${habit.name} is empty.`);
        if (n < 0 || n > 99999999) throw new Error(`Value for ${habit.name} must be 0 or more.`);
        value = Math.round(n * 100) / 100;
      }
      return { habit_id: habit.id, log_date, value };
    },
    (r) => `${r.habit_id}|${r.log_date}`,
    (r) => r.log_date,
    (r) => have.has(`${r.habit_id}|${r.log_date}`),
  );
}

// ---------- habits named in the file that don't exist yet ----------

export type NewHabit = { input: HabitInput; rows: number };

const dayNumber = (key: string) => Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / 86400000;

/** A sensible setup for a habit, guessed from its values in the file. */
function guessHabit(name: string, values: string[], days: string[]): HabitInput {
  const base = { name, category: "general", goal_direction: "at_least" as const, unit: null, workout_activities: null };
  // Any number other than 1/0 means an amount habit (ounces, minutes, ...).
  const isAmount = values.some((v) => v !== "" && !YES.includes(v) && !NO.includes(v) && Number.isFinite(Number(v)));
  if (isAmount) {
    const amounts = values.map(Number).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
    const median = amounts.length ? amounts[Math.floor(amounts.length / 2)] : 1;
    return { ...base, tracking_type: "numeric", target: Math.max(1, Math.round(median)), frequency: "daily" };
  }
  // Check-off habit: done most days → daily; otherwise N times per week.
  const done = days.filter((_, i) => YES.includes(values[i])).sort();
  if (done.length > 0) {
    const spanDays = dayNumber(done[done.length - 1]) - dayNumber(done[0]) + 1;
    const perWeek = Math.round(done.length / Math.max(1, spanDays / 7));
    if (spanDays >= 7 && perWeek < 6)
      return { ...base, tracking_type: "checkbox", target: Math.max(1, perWeek), frequency: "weekly" };
  }
  return { ...base, tracking_type: "checkbox", target: 1, frequency: "daily" };
}

/** Habit names in the file that match no habit (active or archived), with a guessed setup. */
export function missingHabits(text: string, habits: Habit[], today: string): NewHabit[] {
  const known = new Set(habits.map((h) => h.name.trim().toLowerCase()));
  const { rows, fileError } = readRows(text, "habits");
  if (fileError) return [];
  const found = new Map<string, { name: string; values: string[]; days: string[] }>();
  for (const row of rows) {
    const name = row.get("habit").trim();
    const key = name.toLowerCase();
    if (!name || name.length > 80 || known.has(key)) continue;
    let day: string;
    try {
      day = readDate(row, today);
    } catch {
      continue; // reported as a problem by checkHabitLogs
    }
    const f = found.get(key) ?? { name, values: [], days: [] };
    f.values.push(row.get("value").trim().toLowerCase());
    f.days.push(day);
    found.set(key, f);
  }
  return [...found.values()].map((f) => ({ input: guessHabit(f.name, f.values, f.days), rows: f.values.length }));
}

/** Stand-in habits so the preview can check rows for habits not created yet. */
export function placeholderHabits(list: NewHabit[]): Habit[] {
  const now = new Date().toISOString();
  return list.map((n, i) => ({
    ...n.input,
    id: `new:${i}`,
    user_id: "",
    goal_history: [],
    archived_at: null,
    created_at: now,
    updated_at: now,
  }));
}

/** "amount, goal 89 a day" / "check-off, 3× a week" */
export function describeNewHabit(h: HabitInput): string {
  if (h.tracking_type === "numeric") return `amount habit, goal ${h.target} a day`;
  return h.frequency === "weekly" ? `check-off habit, ${h.target}× a week` : "check-off habit, daily";
}

/**
 * Habits whose history should start earlier: stats and charts only count days
 * from a habit's start (created_at), so backfilled days need it moved back.
 */
export function habitStartUpdates(rows: HabitLogRow[], habits: Habit[]): { id: string; start: string }[] {
  const earliest = new Map<string, string>();
  for (const r of rows) {
    if (r.value === 0) continue;
    const e = earliest.get(r.habit_id);
    if (!e || r.log_date < e) earliest.set(r.habit_id, r.log_date);
  }
  const out: { id: string; start: string }[] = [];
  for (const h of habits) {
    const first = earliest.get(h.id);
    const [y, m, d] = (first ?? "").split("-").map(Number);
    if (first && new Date(y, m - 1, d) < new Date(h.created_at)) out.push({ id: h.id, start: first });
  }
  return out;
}

const SETTINGS: Setting[] = ["indoor", "outdoor"];

export function checkWorkouts(text: string, existingDays: string[], today: string): Checked<WorkoutInput> {
  const have = new Set(existingDays);
  return collect<WorkoutInput>(
    text,
    "workouts",
    (row) => {
      const workout_date = readDate(row, today);
      const rawActivity = row.get("activity").toLowerCase();
      const info = ACTIVITIES.find((a) => a.key === rawActivity || a.label.toLowerCase() === rawActivity);
      if (!info)
        throw new Error(
          rawActivity ? `Unknown activity "${row.get("activity")}". Use swim, walk, run, cycle, or strength.` : "Activity is empty.",
        );
      const activity: Activity = info.key;
      const minutes = readNumber(row, "minutes", "Minutes");
      if (minutes === null) throw new Error("Minutes is empty.");
      const distance = readNumber(row, "distance", "Distance");
      const rawUnit = row.get("distance_unit").toLowerCase();
      let distance_unit: DistanceUnit | null = null;
      if (rawUnit) {
        if (!activityInfo(activity).units.includes(rawUnit as DistanceUnit))
          throw new Error(
            info.units.length
              ? `${info.label} distance must be in ${info.units.join(" or ")}.`
              : `${info.label} workouts don't have a distance.`,
          );
        distance_unit = rawUnit as DistanceUnit;
      }
      const rawSetting = row.get("setting").toLowerCase();
      if (rawSetting && !SETTINGS.includes(rawSetting as Setting)) throw new Error("Setting must be indoor or outdoor.");
      const w: WorkoutInput = {
        workout_date,
        activity,
        duration_minutes: minutes,
        distance,
        distance_unit,
        setting: (rawSetting || null) as Setting | null,
        difficulty: readRating(row, "difficulty"),
        enjoyment: readRating(row, "enjoyment"),
        notes: row.get("notes") || null,
      };
      const error = validateWorkout(w, today);
      if (error) throw new Error(error);
      return normalizeWorkout(w);
    },
    null, // several workouts on one day are normal
    (w) => w.workout_date,
    (w) => have.has(w.workout_date),
  );
}

export type WeighInRow = { weigh_date: string; weight_kg: number };

export function checkWeighIns(
  text: string,
  unit: WeightUnit,
  existingDays: string[],
  today: string,
): Checked<WeighInRow> {
  const have = new Set(existingDays);
  return collect(
    text,
    "weights",
    (row) => {
      const weigh_date = readDate(row, today);
      const weight = readNumber(row, "weight", "Weight");
      if (weight === null) throw new Error("Weight is empty.");
      const rawUnit = row.get("unit").toLowerCase();
      const rowUnit: WeightUnit | null = ["lb", "lbs", "pound", "pounds"].includes(rawUnit)
        ? "lb"
        : ["kg", "kgs", "kilograms"].includes(rawUnit)
          ? "kg"
          : rawUnit === ""
            ? unit
            : null;
      if (!rowUnit) throw new Error(`Unit "${row.get("unit")}" should be lb or kg.`);
      const weight_kg = toKg(weight, rowUnit);
      if (weight_kg < 20 || weight_kg > 400) throw new Error(`${weight} ${rowUnit} is outside the allowed range.`);
      return { weigh_date, weight_kg };
    },
    (r) => r.weigh_date,
    (r) => r.weigh_date,
    (r) => have.has(r.weigh_date),
  );
}

export type JournalRow = { entry_date: string; body: string; mood: number | null };

export function checkJournal(text: string, existingDays: string[], today: string): Checked<JournalRow> {
  const have = new Set(existingDays);
  return collect(
    text,
    "journal",
    (row) => {
      const entry_date = readDate(row, today);
      const rawMood = row.get("mood");
      let mood: number | null = null;
      if (rawMood) {
        const named = MOODS.findIndex((m) => m.toLowerCase() === rawMood.toLowerCase());
        mood = named >= 0 ? named + 1 : Number(rawMood);
        if (!Number.isInteger(mood) || mood < 1 || mood > 5)
          throw new Error(`Mood "${rawMood}" should be 1–5 or ${MOODS.join(", ")}.`);
      }
      const body = row.get("entry");
      if (!body && mood === null) throw new Error("Needs a mood, an entry, or both.");
      if (body.length > MAX_JOURNAL) throw new Error(`Entry is over ${MAX_JOURNAL} characters.`);
      return { entry_date, body, mood };
    },
    (r) => r.entry_date,
    (r) => r.entry_date,
    (r) => have.has(r.entry_date),
  );
}

// ---------- export ----------

const header = (kind: ImportKind) => IMPORT_KINDS.find((k) => k.kind === kind)!.columns;

export function habitLogsCsv(habits: Habit[], logs: Pick<HabitLog, "habit_id" | "log_date" | "value">[]): string {
  const byId = new Map(habits.map((h) => [h.id, h]));
  const rows = logs
    .filter((l) => byId.has(l.habit_id))
    .sort((a, b) => a.log_date.localeCompare(b.log_date))
    .map((l) => {
      const h = byId.get(l.habit_id)!;
      return [l.log_date, h.name, h.tracking_type === "checkbox" ? (l.value > 0 ? "yes" : "no") : l.value];
    });
  return toCsv([header("habits"), ...rows]);
}

export function workoutsCsv(workouts: Workout[]): string {
  const rows = [...workouts]
    .sort((a, b) => a.workout_date.localeCompare(b.workout_date))
    .map((w) => [
      w.workout_date,
      w.activity,
      w.duration_minutes,
      w.distance,
      w.distance_unit,
      w.setting,
      w.difficulty,
      w.enjoyment,
      w.notes,
    ]);
  return toCsv([header("workouts"), ...rows]);
}

export function weighInsCsv(list: Pick<WeighIn, "weigh_date" | "weight_kg">[], unit: WeightUnit): string {
  const rows = [...list]
    .sort((a, b) => a.weigh_date.localeCompare(b.weigh_date))
    .map((w) => [w.weigh_date, showWeight(w.weight_kg, unit), unit]);
  return toCsv([header("weights"), ...rows]);
}

export function journalCsv(entries: Pick<JournalEntry, "entry_date" | "mood" | "body">[]): string {
  const rows = [...entries]
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
    .map((e) => [e.entry_date, e.mood, e.body]);
  return toCsv([header("journal"), ...rows]);
}
