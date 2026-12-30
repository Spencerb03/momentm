import type { Habit } from "./types";
import type { HydrationUnit } from "./preferences";

export type WaterSettings = {
  habitId: string;
  separate: boolean;
  reminders: boolean;
  presets: {name:string; ml:number}[];
};

const ounce = 29.5735295625;
export function mlPerUnit(unit?:string|null) {
  switch (unit?.trim().toLowerCase()) {
    case "oz": case "fl oz": case "fl. oz.": case "ounce": case "ounces": return ounce;
    case "cup": case "cups": return 8*ounce;
    case "gal": case "gallon": case "gallons": return 128*ounce;
    case "ml": case "milliliter": case "milliliters": return 1;
    case "l": case "liter": case "liters": case "litre": case "litres": return 1000;
    default: return 0;
  }
}

export function waterDefaults(unit:HydrationUnit) {
  const sizes={oz:[8,16,24],cups:[1,2,3],ml:[250,500,750],L:[0.25,0.5,0.75]};
  return sizes[unit].map(n=>({name:"",ml:n*mlPerUnit(unit)}));
}

export function canTrackWater(h:Habit) {
  return !h.archived_at && h.tracking_type==="numeric" && h.frequency==="daily" &&
    h.goal_direction==="at_least" && mlPerUnit(h.unit)>0 && !h.workout_activities?.length;
}

export function waterHabit(habits:Habit[], id?:string) {
  const eligible=habits.filter(canTrackWater);
  if (id) return eligible.find(h=>h.id===id);
  const candidates=eligible.filter(h=>h.category==="hydration" && /\bwater\b/i.test(h.name));
  return candidates.length===1 ? candidates[0] : undefined;
}

export const roundWater=(value:number)=>Math.round(value*100)/100;

export function waterPace(minutes:number, amount:number, goal:number) {
  const start=6*60, end=22*60;
  const expected=Math.min(1,Math.max(0,(minutes-start)/(end-start)))*goal;
  return {expected, behind:goal>0 && minutes>=start && minutes<end && expected-amount>=goal*0.1};
}

export function waterGoal(habit:number, challenge?:number, separate=false) {
  return separate ? habit : challenge ?? habit;
}
