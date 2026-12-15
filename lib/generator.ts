// Template-based workout generator (no AI, no database).
// Builds swim or strength workouts from a small built-in library using simple
// rules for time, focus, experience level, equipment, and exercises to avoid.
// Each call shuffles choices, so asking for several options gives variety.

import type { DistanceUnit } from "./types";

export type GenType = "strength" | "swim";
export type Level = "beginner" | "intermediate" | "advanced";
export type StrengthFocus = "full" | "upper" | "lower" | "core";
export type SwimFocus = "endurance" | "speed" | "technique" | "mixed";
export type Equipment = "bodyweight" | "dumbbells" | "gym";

export type GeneratorInput = {
  type: GenType;
  duration: number; // minutes, 10–90 in steps of 5
  level: Level;
  strengthFocus: StrengthFocus;
  swimFocus: SwimFocus;
  equipment: Equipment;
  poolUnit: Extract<DistanceUnit, "yd" | "m">;
  avoid: string[]; // exercise / swim element names to leave out
};

export type GeneratedSection = { name: string; items: string[] };
export type GeneratedWorkout = {
  title: string;
  type: GenType;
  duration: number;
  sections: GeneratedSection[];
  totalDistance?: number; // swims only
  unit?: DistanceUnit;
};

export const DURATIONS = Array.from({ length: 17 }, (_, i) => 10 + i * 5); // 10…90

// ---------------------------------------------------------------------------
// Strength
// ---------------------------------------------------------------------------

type Pattern = "push" | "pull" | "legs" | "hinge" | "core" | "arms";
type Exercise = { name: string; pattern: Pattern; equipment: Equipment; timed?: boolean };

export const EXERCISES: Exercise[] = [
  // push
  { name: "Push-ups", pattern: "push", equipment: "bodyweight" },
  { name: "Pike push-ups", pattern: "push", equipment: "bodyweight" },
  { name: "Dumbbell bench press", pattern: "push", equipment: "dumbbells" },
  { name: "Dumbbell shoulder press", pattern: "push", equipment: "dumbbells" },
  { name: "Barbell bench press", pattern: "push", equipment: "gym" },
  { name: "Dips", pattern: "push", equipment: "gym" },
  // pull
  { name: "Superman pulls", pattern: "pull", equipment: "bodyweight" },
  { name: "Dumbbell rows", pattern: "pull", equipment: "dumbbells" },
  { name: "Dumbbell reverse flys", pattern: "pull", equipment: "dumbbells" },
  { name: "Pull-ups", pattern: "pull", equipment: "gym" },
  { name: "Lat pulldown", pattern: "pull", equipment: "gym" },
  { name: "Seated cable row", pattern: "pull", equipment: "gym" },
  // legs
  { name: "Bodyweight squats", pattern: "legs", equipment: "bodyweight" },
  { name: "Lunges", pattern: "legs", equipment: "bodyweight" },
  { name: "Step-ups", pattern: "legs", equipment: "bodyweight" },
  { name: "Goblet squats", pattern: "legs", equipment: "dumbbells" },
  { name: "Dumbbell split squats", pattern: "legs", equipment: "dumbbells" },
  { name: "Barbell back squat", pattern: "legs", equipment: "gym" },
  { name: "Leg press", pattern: "legs", equipment: "gym" },
  // hinge
  { name: "Glute bridges", pattern: "hinge", equipment: "bodyweight" },
  { name: "Single-leg glute bridges", pattern: "hinge", equipment: "bodyweight" },
  { name: "Dumbbell Romanian deadlifts", pattern: "hinge", equipment: "dumbbells" },
  { name: "Deadlifts", pattern: "hinge", equipment: "gym" },
  { name: "Hip thrusts", pattern: "hinge", equipment: "gym" },
  // arms
  { name: "Dumbbell curls", pattern: "arms", equipment: "dumbbells" },
  { name: "Dumbbell triceps extensions", pattern: "arms", equipment: "dumbbells" },
  { name: "Cable triceps pushdowns", pattern: "arms", equipment: "gym" },
  // core
  { name: "Plank", pattern: "core", equipment: "bodyweight", timed: true },
  { name: "Side plank", pattern: "core", equipment: "bodyweight", timed: true },
  { name: "Dead bugs", pattern: "core", equipment: "bodyweight" },
  { name: "Bicycle crunches", pattern: "core", equipment: "bodyweight" },
  { name: "Russian twists", pattern: "core", equipment: "bodyweight" },
  { name: "Hanging knee raises", pattern: "core", equipment: "gym" },
  { name: "Cable woodchops", pattern: "core", equipment: "gym" },
];

const FOCUS_PATTERNS: Record<StrengthFocus, Pattern[]> = {
  full: ["legs", "push", "pull", "hinge", "core"],
  upper: ["push", "pull", "arms", "core"],
  lower: ["legs", "hinge", "legs", "core"],
  core: ["core"],
};

const EQUIPMENT_ALLOWED: Record<Equipment, Equipment[]> = {
  bodyweight: ["bodyweight"],
  dumbbells: ["bodyweight", "dumbbells"],
  gym: ["bodyweight", "dumbbells", "gym"],
};

const STRENGTH_LEVEL = {
  beginner: { sets: 2, reps: "10–12", hold: "20–30 sec", minutesPerExercise: 6 },
  intermediate: { sets: 3, reps: "8–12", hold: "30–45 sec", minutesPerExercise: 8 },
  advanced: { sets: 4, reps: "6–10", hold: "45–60 sec", minutesPerExercise: 10 },
};

/** Exercises the user can choose to avoid, given focus and equipment. */
export function avoidableExercises(focus: StrengthFocus, equipment: Equipment): string[] {
  const patterns = new Set(FOCUS_PATTERNS[focus]);
  return EXERCISES.filter(
    (e) => patterns.has(e.pattern) && EQUIPMENT_ALLOWED[equipment].includes(e.equipment),
  ).map((e) => e.name);
}

function generateStrength(input: GeneratorInput): GeneratedWorkout {
  const cfg = STRENGTH_LEVEL[input.level];
  const warm = input.duration >= 30 ? 5 : 3;
  const cool = input.duration >= 30 ? 5 : 2;
  const mainMinutes = input.duration - warm - cool;
  const count = Math.max(2, Math.floor(mainMinutes / cfg.minutesPerExercise));
  // Short workouts: use fewer sets so everything still fits in the time.
  const minutesPerSet = cfg.minutesPerExercise / cfg.sets;
  const sets = Math.max(1, Math.min(cfg.sets, Math.floor(mainMinutes / count / minutesPerSet)));

  const allowed = EXERCISES.filter(
    (e) => EQUIPMENT_ALLOWED[input.equipment].includes(e.equipment) && !input.avoid.includes(e.name),
  );
  const patterns = FOCUS_PATTERNS[input.strengthFocus];
  const used = new Set<string>();
  const chosen: Exercise[] = [];

  // Walk through the focus's movement patterns in turn, picking a random
  // unused exercise for each, until we have enough or run out of options.
  for (let i = 0; chosen.length < count && i < count * patterns.length * 2; i++) {
    const pattern = patterns[i % patterns.length];
    const options = shuffle(allowed.filter((e) => e.pattern === pattern && !used.has(e.name)));
    if (options.length === 0) continue;
    chosen.push(options[0]);
    used.add(options[0].name);
  }

  const restText = input.level === "advanced" ? "90 sec" : "60 sec";
  const focusLabel = { full: "Full-body", upper: "Upper-body", lower: "Lower-body", core: "Core" }[
    input.strengthFocus
  ];

  return {
    title: `${focusLabel} strength`,
    type: "strength",
    duration: input.duration,
    sections: [
      { name: `Warm-up (${warm} min)`, items: ["Light cardio (marching, jumping jacks)", "Dynamic stretches for the muscles you'll train"] },
      {
        name: `Main (${mainMinutes} min, rest ${restText} between sets)`,
        items: chosen.length
          ? chosen.map((e) => `${e.name}: ${sets} × ${e.timed ? cfg.hold : cfg.reps}`)
          : ["No exercises match these settings. Try other equipment or avoid fewer exercises."],
      },
      { name: `Cool-down (${cool} min)`, items: ["Easy walking", "Static stretches, 20–30 sec each"] },
    ],
  };
}

// ---------------------------------------------------------------------------
// Swim
// ---------------------------------------------------------------------------

export const SWIM_ELEMENTS = ["Backstroke", "Breaststroke", "Butterfly", "Kick sets", "Pull (buoy)", "Drills"];

/** Seconds per 100 (yd or m) including short rests, by level. */
const SWIM_PACE: Record<Level, number> = { beginner: 165, intermediate: 120, advanced: 95 };
const DRILLS = ["catch-up", "fingertip drag", "6-kick switch", "single-arm", "fist"];
const STEADY_STYLES = ["at a steady pace", "negative split (2nd half faster)", "building speed each rep"];
const SPEED_STYLES = ["fast", "descend 1–4 (each one faster)", "sprint the first half, easy the second"];

/** Distance that fits in `seconds` at `pace`, rounded down to a multiple of `step`. */
function fit(seconds: number, pace: number, step: number): number {
  return Math.max(step, Math.floor((seconds / pace) * 100 / step) * step);
}

function generateSwim(input: GeneratorInput): GeneratedWorkout {
  const u = input.poolUnit;
  const pace = SWIM_PACE[input.level];
  const total = input.duration * 60;
  const can = (el: string) => !input.avoid.includes(el);
  const otherStrokes = ["Backstroke", "Breaststroke", "Butterfly"].filter(can);

  // Time budget: 20% warm-up, 10% cool-down, 70% main set.
  const warmDist = fit(total * 0.2, pace, 50);
  const coolDist = fit(total * 0.1, pace, 50);
  const mainSeconds = total * 0.7;

  const warm: string[] = [];
  if (can("Kick sets") && warmDist >= 200) {
    const kick = Math.round((warmDist * 0.3) / 50) * 50;
    warm.push(`${warmDist - kick} ${u} easy freestyle`, `${kick} ${u} easy kick`);
  } else {
    warm.push(`${warmDist} ${u} easy freestyle`);
  }

  const main: string[] = [];
  let mainDist = 0;
  const add = (reps: number, dist: number, text: string) => {
    if (reps < 1) return;
    main.push(`${reps} × ${dist} ${u} ${text}`);
    mainDist += reps * dist;
  };

  const repLong = pick(input.level === "beginner" ? [50, 100] : [100, 200, 300]);
  const repShort = pick(input.level === "advanced" ? [50, 100] : [25, 50]);

  switch (input.swimFocus) {
    case "endurance": {
      const strokeShare = otherStrokes.length ? 0.2 : 0;
      add(Math.floor(fit(mainSeconds * (1 - strokeShare), pace, 25) / repLong), repLong, `freestyle ${pick(STEADY_STYLES)}, 15–20 sec rest`);
      if (strokeShare) add(Math.floor(fit(mainSeconds * strokeShare, pace, 25) / 50), 50, `${pick(otherStrokes).toLowerCase()}, 15 sec rest`);
      break;
    }
    case "speed": {
      // Fast swims need more rest, so fewer yards fit in the same time.
      add(Math.floor(fit(mainSeconds * 0.7, pace * 1.4, 25) / repShort), repShort, `${pick(SPEED_STYLES)}, 30–45 sec rest`);
      const recovery = [
        "easy recovery swim, 20 sec rest",
        ...(can("Pull (buoy)") ? ["easy pull with buoy, 20 sec rest"] : []),
        ...otherStrokes.map((s) => `easy ${s.toLowerCase()}, 20 sec rest`),
      ];
      add(Math.floor(fit(mainSeconds * 0.3, pace, 25) / 100), 100, pick(recovery));
      break;
    }
    case "technique": {
      if (can("Drills")) add(Math.floor(fit(mainSeconds * 0.5, pace * 1.2, 25) / 50), 50, `drill/swim by 25 (${pick(DRILLS)}), 15 sec rest`);
      else add(Math.floor(fit(mainSeconds * 0.5, pace, 25) / 100), 100, "freestyle, focus on long strokes, 15 sec rest");
      if (can("Pull (buoy)")) add(Math.floor(fit(mainSeconds * 0.3, pace, 25) / 100), 100, "pull with buoy, 15 sec rest");
      else add(Math.floor(fit(mainSeconds * 0.3, pace, 25) / 100), 100, "freestyle, breathe every 3, 15 sec rest");
      if (can("Kick sets")) add(Math.floor(fit(mainSeconds * 0.2, pace * 1.3, 25) / 50), 50, "kick, 15 sec rest");
      else add(Math.floor(fit(mainSeconds * 0.2, pace, 25) / 50), 50, "easy freestyle, 10 sec rest");
      break;
    }
    case "mixed": {
      add(Math.floor(fit(mainSeconds * 0.45, pace, 25) / repLong), repLong, "freestyle at a steady pace, 15 sec rest");
      if (otherStrokes.length) add(Math.floor(fit(mainSeconds * 0.25, pace * 1.1, 25) / 50), 50, `${otherStrokes.map((s) => s.toLowerCase()).join(" / ")} (rotate), 15 sec rest`);
      add(Math.floor(fit(mainSeconds * 0.2, pace * 1.4, 25) / repShort), repShort, `${pick(SPEED_STYLES)}, 30 sec rest`);
      if (can("Kick sets")) add(Math.floor(fit(mainSeconds * 0.1, pace * 1.3, 25) / 50), 50, "kick, 15 sec rest");
      break;
    }
  }

  const focusLabel = { endurance: "Endurance", speed: "Speed", technique: "Technique", mixed: "Mixed" }[input.swimFocus];

  return {
    title: `${focusLabel} swim`,
    type: "swim",
    duration: input.duration,
    unit: u,
    totalDistance: warmDist + mainDist + coolDist,
    sections: [
      { name: `Warm-up (${warmDist} ${u})`, items: warm },
      { name: `Main set (${mainDist} ${u})`, items: main },
      { name: `Cool-down (${coolDist} ${u})`, items: [`${coolDist} ${u} easy, any stroke`] },
    ],
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function generateWorkout(input: GeneratorInput): GeneratedWorkout {
  return input.type === "swim" ? generateSwim(input) : generateStrength(input);
}

/** Up to `count` options, trying to avoid exact duplicates. */
export function generateOptions(input: GeneratorInput, count: number): GeneratedWorkout[] {
  const results: GeneratedWorkout[] = [];
  const seen = new Set<string>();
  for (let tries = 0; results.length < count && tries < count * 10; tries++) {
    const w = generateWorkout(input);
    const key = JSON.stringify(w.sections);
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(w);
  }
  return results;
}

/** Plain-text version of a workout (full length). */
export function workoutPlainText(w: GeneratedWorkout): string {
  const lines = [`Generated: ${w.title}`];
  for (const s of w.sections) {
    lines.push(`${s.name}:`);
    for (const item of s.items) lines.push(`- ${item}`);
  }
  return lines.join("\n");
}

/** Plain-text version saved in the logged workout's notes (max 1000 characters). */
export function workoutToText(w: GeneratedWorkout): string {
  return workoutPlainText(w).slice(0, 1000);
}

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}
