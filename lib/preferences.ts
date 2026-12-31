import { cleanAlerts, type Alerts } from "./notifications";
import type { WaterSettings } from "./water";
// General preferences: units (beyond distance/pool, which stay on the
// profile), week start, workout defaults, pool length, motivational messages,
// completion animations, and reduced motion. Pure functions (no DOM, no
// database) so they're easy to test.
//
// Rules:
// - These only fill in defaults; every form can still be changed per entry.
// - Body stats and weigh-ins are stored in cm/kg, so switching units never
//   changes saved numbers, only how they're shown.

export type WeightUnit = "lb" | "kg";
export type HeightUnit = "ft_in" | "cm";
export type HydrationUnit = "oz" | "ml" | "L" | "cups";
export type WeekStart = 0 | 1; // 0 = Sunday, 1 = Monday

export type Preferences = {
  water?: WaterSettings;
  notifications?: Alerts;
  nutrition_metrics: string[];
  weight_unit: WeightUnit;
  height_unit: HeightUnit;
  hydration_unit: HydrationUnit;
  pool_length: number | null; // in the profile's pool unit (yd or m)
  week_start: WeekStart;
  default_duration: number; // minutes, for new workouts and plans
  default_difficulty: number | null; // 1–5, or none
  confirm_regenerate: boolean; // ask before Generate replaces an edited workout
  show_motivation: boolean;
  show_animations: boolean;
  reduce_motion: boolean;
};

export const DEFAULT_PREFS: Preferences = {
  nutrition_metrics: ["calories","protein","carbs","fat"],
  weight_unit: "lb",
  height_unit: "ft_in",
  hydration_unit: "oz",
  pool_length: null,
  week_start: 1,
  default_duration: 30,
  default_difficulty: null,
  confirm_regenerate: true,
  show_motivation: true,
  show_animations: true,
  reduce_motion: false,
};

export const HYDRATION_UNITS: { value: HydrationUnit; label: string }[] = [
  { value: "oz", label: "oz" },
  { value: "ml", label: "ml" },
  { value: "L", label: "L" },
  { value: "cups", label: "cups" },
];

const oneOf = <T extends string | number>(
  v: unknown,
  options: readonly T[],
  fallback: T,
): T => (options.includes(v as T) ? (v as T) : fallback);

/** Anything read from storage → valid preferences (bad parts fall back to defaults). */
export function cleanPrefs(raw: unknown): Preferences {
  const x = (raw ?? {}) as Partial<Record<keyof Preferences, unknown>>;
  const pool = Number(x.pool_length);
  const duration = Number(x.default_duration);
  return {
    water: cleanWater(x.water),
    notifications: x.notifications ? cleanAlerts(x.notifications) : undefined,
    nutrition_metrics: Array.isArray(x.nutrition_metrics) ? x.nutrition_metrics.filter(k=>typeof k==="string") : DEFAULT_PREFS.nutrition_metrics,
    weight_unit: oneOf(x.weight_unit, ["lb", "kg"] as const, "lb"),
    height_unit: oneOf(x.height_unit, ["ft_in", "cm"] as const, "ft_in"),
    hydration_unit: oneOf(
      x.hydration_unit,
      ["oz", "ml", "L", "cups"] as const,
      "oz",
    ),
    pool_length:
      x.pool_length != null && Number.isFinite(pool) && pool >= 5 && pool <= 200
        ? pool
        : null,
    week_start: x.week_start === 0 ? 0 : 1,
    default_duration:
      Number.isInteger(duration) && duration >= 1 && duration <= 600
        ? duration
        : DEFAULT_PREFS.default_duration,
    default_difficulty: [1, 2, 3, 4, 5].includes(x.default_difficulty as number)
      ? (x.default_difficulty as number)
      : null,
    confirm_regenerate: x.confirm_regenerate !== false,
    show_motivation: x.show_motivation !== false,
    show_animations: x.show_animations !== false,
    reduce_motion: x.reduce_motion === true,
  };
}

/** Problems with typed values in the settings form, or null. */
export function validatePrefsInput(
  durationText: string,
  poolText: string,
): string | null {
  const d = Number(durationText);
  if (!Number.isInteger(d) || d < 1 || d > 600)
    return "Default duration must be a whole number of minutes (1–600).";
  if (poolText.trim() !== "") {
    const p = Number(poolText);
    if (!Number.isFinite(p) || p < 5 || p > 200)
      return "Pool length must be between 5 and 200.";
  }
  return null;
}

/** Laps × pool length → distance (rounded to 0.1). */
export function lapsToDistance(laps: number, poolLength: number): number {
  return Math.round(laps * poolLength * 10) / 10;
}

const MESSAGES = [
  "Small steps add up.",
  "Show up today; momentum does the rest.",
  "Progress, not perfection.",
  "One good day at a time.",
  "Consistency beats intensity.",
  "You don't have to be extreme, just consistent.",
  "Done is better than perfect.",
];

/** A motivational line that stays the same all day and changes each day. */
export function messageFor(date: string): string {
  const n = [...date].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return MESSAGES[n % MESSAGES.length];
}

export const PREFS_KEY = "momentm.prefs"; // this device's cached copy

/** Runs in <head> before the page paints: reduced motion without a flash. */
export const PREFS_SCRIPT = `try{var p=JSON.parse(localStorage.getItem("${PREFS_KEY}")||"{}");if(p.reduce_motion===true)document.documentElement.setAttribute("data-reduce-motion","true")}catch(e){}`;

// ---------- Imperial / Metric shortcut ----------

export type UnitSystem = "imperial" | "metric" | "custom";
export type AllUnits = {
  weight_unit: WeightUnit;
  height_unit: HeightUnit;
  hydration_unit: HydrationUnit;
  distance_unit: "mi" | "km";
  pool_unit: "yd" | "m";
};

export const UNIT_SYSTEMS: Record<"imperial" | "metric", AllUnits> = {
  imperial: { weight_unit: "lb", height_unit: "ft_in", hydration_unit: "oz", distance_unit: "mi", pool_unit: "yd" },
  metric: { weight_unit: "kg", height_unit: "cm", hydration_unit: "ml", distance_unit: "km", pool_unit: "m" },
};

/** "imperial" / "metric" when every unit matches one system, else "custom". */
export function unitSystem(u: AllUnits): UnitSystem {
  for (const s of ["imperial", "metric"] as const) {
    const set = UNIT_SYSTEMS[s];
    if ((Object.keys(set) as (keyof AllUnits)[]).every((k) => u[k] === set[k])) return s;
  }
  return "custom";
}

function cleanWater(raw:unknown):WaterSettings | undefined {
  const w=raw as Partial<WaterSettings> | null;
  if (!w || typeof w.habitId!=="string" || !Array.isArray(w.presets)) return undefined;
  return {habitId:w.habitId, separate:w.separate===true, reminders:w.reminders!==false,
    presets:w.presets.filter(p=>typeof p?.name==="string" && Number.isFinite(p.ml) && p.ml>0)};
}
