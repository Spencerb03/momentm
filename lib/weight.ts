// Weigh-in rules (pure functions). Weights are stored in kg and shown in
// lb or kg, following the profile's units (miles → pounds).

import type { WeighIn } from "./types";

const KG_PER_LB = 0.45359237;
const round1 = (n: number) => Math.round(n * 10) / 10;

export type WeightUnit = "lb" | "kg";

/** kg → the shown unit, to 0.1. */
export const showWeight = (kg: number, unit: WeightUnit) => round1(unit === "lb" ? kg / KG_PER_LB : kg);

/** A typed weight in the shown unit → kg (2 decimals, so lb round-trips to 0.1). */
export const toKg = (value: number, unit: WeightUnit) =>
  Math.round((unit === "lb" ? value * KG_PER_LB : value) * 100) / 100;

export function validateWeight(text: string, unit: WeightUnit, date: string, today: string): string | null {
  const value = Number(text);
  if (text.trim() === "" || !Number.isFinite(value)) return "Enter your weight as a number.";
  const kg = toKg(value, unit);
  if (kg < 20 || kg > 400) return unit === "lb" ? "Weight must be between 45 and 880 lb." : "Weight must be between 20 and 400 kg.";
  if (!date) return "Pick a date.";
  if (date > today) return "Weigh-ins can't be in the future.";
  return null;
}

/** Newest first, plus the change from the weigh-in before the newest. */
export function weightSummary(list: WeighIn[], unit: WeightUnit) {
  const sorted = [...list].sort((a, b) => (a.weigh_date < b.weigh_date ? 1 : -1));
  const latest = sorted[0] ?? null;
  const previous = sorted[1] ?? null;
  const change =
    latest && previous ? round1(showWeight(latest.weight_kg, unit) - showWeight(previous.weight_kg, unit)) : null;
  return { sorted, latest, previous, change };
}

/** "+1.2 lb", "−0.8 lb", "No change". */
export function formatChange(change: number, unit: WeightUnit): string {
  if (change === 0) return "No change";
  return `${change > 0 ? "+" : "−"}${Math.abs(change)} ${unit}`;
}
