// Profile defaults, validation, unit conversions, and helpers that other
// features use (preferred distance unit, greeting). Pure functions.

import type { Activity, DistanceUnit, Profile } from "./types";

export const DEFAULT_PROFILE: Profile = {
  display_name: null,
  strength_level: "intermediate",
  swim_level: "intermediate",
  equipment: "dumbbells",
  avoid: [],
  distance_unit: "mi",
  pool_unit: "yd",
  height_cm: null,
  weight_kg: null,
};

/** Imperial when distances are in miles; metric when in km. */
export const isImperial = (p: Profile) => p.distance_unit === "mi";

const CM_PER_IN = 2.54;
const KG_PER_LB = 0.45359237;
const round1 = (n: number) => Math.round(n * 10) / 10;

export const inchesToCm = (inches: number) => round1(inches * CM_PER_IN);
export const lbToKg = (lb: number) => round1(lb * KG_PER_LB);
export const kgToLb = (kg: number) => Math.round(kg / KG_PER_LB);
export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  let feet = Math.floor(cm / CM_PER_IN / 12);
  let inches = Math.round(cm / CM_PER_IN - feet * 12);
  if (inches === 12) {
    feet += 1;
    inches = 0;
  }
  return { feet, inches };
}

export function validateProfile(p: Profile): string | null {
  if (p.display_name && p.display_name.trim().length > 40) return "Name must be 40 characters or fewer.";
  if (p.height_cm !== null && !(Number.isFinite(p.height_cm) && p.height_cm >= 50 && p.height_cm <= 275))
    return "Height looks off. Check the number (or leave it blank).";
  if (p.weight_kg !== null && !(Number.isFinite(p.weight_kg) && p.weight_kg >= 20 && p.weight_kg <= 400))
    return "Weight looks off. Check the number (or leave it blank).";
  return null;
}

/** Builds the saved object field by field (no extra properties). */
export function normalizeProfile(p: Profile): Profile {
  return {
    display_name: p.display_name?.trim() || null,
    strength_level: p.strength_level,
    swim_level: p.swim_level,
    equipment: p.equipment,
    avoid: [...new Set(p.avoid)],
    distance_unit: p.distance_unit,
    pool_unit: p.pool_unit,
    height_cm: p.height_cm,
    weight_kg: p.weight_kg,
  };
}

/** Default distance unit for an activity: pool unit for swims, else mi/km. */
export function preferredUnit(activity: Activity, p: Profile): DistanceUnit | null {
  if (activity === "strength") return null;
  return activity === "swim" ? p.pool_unit : p.distance_unit;
}

/** "Good morning, Sam" style greeting for the given hour (0–23). */
export function greeting(hour: number, name: string | null): string {
  const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return name ? `${part}, ${name}` : part;
}
