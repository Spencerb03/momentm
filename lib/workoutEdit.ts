// Editing a generated workout before it's logged. The generator makes plain
// text lines ("4 × 100 yd freestyle, 15 sec rest"); here each line is split
// into fields (reps, distance, description / exercise, sets, reps) so totals
// can be recalculated, then turned back into a GeneratedWorkout to log.
// Pure functions (no React, no database) so they're easy to test.

import { workoutPlainText, type GeneratedSection, type GeneratedWorkout, type GenType } from "./generator";
import type { DistanceUnit } from "./types";

/** Number fields are kept as text so they can be empty while typing. */
export type EditLine =
  | { kind: "swim"; reps: string; dist: string; text: string }
  | { kind: "lift"; name: string; sets: string; reps: string }
  | { kind: "note"; text: string };

export type LineKind = EditLine["kind"];

export type EditSection = {
  base: string; // "Warm-up"
  detail: string; // text in brackets for strength ("5 min"); swims recalculate it
  lineKind: LineKind; // what "Add line" adds
  lines: EditLine[];
};

export type WorkoutDraft = {
  title: string;
  type: GenType;
  unit?: DistanceUnit;
  duration: string;
  difficulty: number | null;
  enjoyment: number | null;
  sections: EditSection[];
};

export const MAX_TITLE = 60;
export const MAX_LINE_TEXT = 80;
const MAX_NOTES = 1000; // same limit as a workout's notes

const SWIM_SETS = /^(\d+) × (\d+) (yd|m) ?(.*)$/;
const SWIM_SINGLE = /^(\d+) (yd|m) ?(.*)$/;
const LIFT = /^(.+): (\d+) × (.+)$/;

function parseLine(item: string, type: GenType): EditLine | null {
  if (type === "swim") {
    const sets = item.match(SWIM_SETS);
    if (sets) return { kind: "swim", reps: sets[1], dist: sets[2], text: sets[4] };
    const single = item.match(SWIM_SINGLE);
    if (single) return { kind: "swim", reps: "1", dist: single[1], text: single[3] };
  } else {
    const lift = item.match(LIFT);
    if (lift) return { kind: "lift", name: lift[1], sets: lift[2], reps: lift[3] };
    // Placeholder shown when nothing matched the settings: start empty instead.
    if (item.startsWith("No exercises match")) return null;
  }
  return { kind: "note", text: item };
}

function splitName(name: string): { base: string; detail: string } {
  const m = name.match(/^(.*?) \((.*)\)$/);
  return m ? { base: m[1], detail: m[2] } : { base: name, detail: "" };
}

/** A generated workout → editable fields. */
export function toDraft(w: GeneratedWorkout, difficulty: number | null = null): WorkoutDraft {
  return {
    title: w.title,
    type: w.type,
    unit: w.unit,
    duration: String(w.duration),
    difficulty,
    enjoyment: null,
    sections: w.sections.map((s) => {
      const { base, detail } = splitName(s.name);
      const lines = s.items.map((item) => parseLine(item, w.type)).filter((l): l is EditLine => l !== null);
      const lineKind: LineKind =
        w.type === "swim" ? "swim" : base.startsWith("Main") || lines.some((l) => l.kind === "lift") ? "lift" : "note";
      return { base, detail, lineKind, lines };
    }),
  };
}

export function emptyLine(kind: LineKind): EditLine {
  if (kind === "swim") return { kind, reps: "1", dist: "", text: "" };
  if (kind === "lift") return { kind, name: "", sets: "3", reps: "" };
  return { kind, text: "" };
}

const wholeIn = (text: string, min: number, max: number) => {
  const n = Number(text);
  return text.trim() !== "" && Number.isInteger(n) && n >= min && n <= max ? n : null;
};

/** Distance of one line (0 if not a swim line or not filled in yet). */
export function lineDistance(line: EditLine): number {
  if (line.kind !== "swim") return 0;
  return (wholeIn(line.reps, 1, 99) ?? 0) * (wholeIn(line.dist, 1, 5000) ?? 0);
}

export const sectionDistance = (s: EditSection) => s.lines.reduce((sum, l) => sum + lineDistance(l), 0);
export const draftDistance = (d: WorkoutDraft) => d.sections.reduce((sum, s) => sum + sectionDistance(s), 0);

function lineText(line: EditLine, unit?: DistanceUnit): string {
  if (line.kind === "swim") {
    const reps = Number(line.reps);
    const text = line.text.trim();
    return `${reps > 1 ? `${reps} × ` : ""}${Number(line.dist)} ${unit ?? ""}${text ? ` ${text}` : ""}`;
  }
  if (line.kind === "lift") return `${line.name.trim()}: ${Number(line.sets)} × ${line.reps.trim()}`;
  return line.text.trim();
}

function sectionName(s: EditSection, d: WorkoutDraft): string {
  const detail = d.type === "swim" ? `${sectionDistance(s)} ${d.unit ?? ""}` : s.detail;
  return detail ? `${s.base} (${detail})` : s.base;
}

/** Editable fields → a workout (empty sections are left out). Check validateDraft first. */
export function fromDraft(d: WorkoutDraft): GeneratedWorkout {
  const sections: GeneratedSection[] = d.sections
    .filter((s) => s.lines.length > 0)
    .map((s) => ({ name: sectionName(s, d), items: s.lines.map((l) => lineText(l, d.unit)) }));
  const total = draftDistance(d);
  return {
    title: d.title.trim(),
    type: d.type,
    duration: Number(d.duration),
    sections,
    ...(d.type === "swim" ? { unit: d.unit, totalDistance: total > 0 ? total : undefined } : {}),
  };
}

function lineProblem(line: EditLine): string | null {
  if (line.kind === "swim") {
    if (wholeIn(line.reps, 1, 99) === null) return "reps must be a whole number from 1 to 99.";
    if (wholeIn(line.dist, 1, 5000) === null) return "distance must be a whole number from 1 to 5000.";
    if (line.text.length > MAX_LINE_TEXT) return `description must be ${MAX_LINE_TEXT} characters or fewer.`;
  } else if (line.kind === "lift") {
    if (!line.name.trim()) return "add an exercise name (or remove the line).";
    if (wholeIn(line.sets, 1, 20) === null) return "sets must be a whole number from 1 to 20.";
    if (!line.reps.trim()) return "add reps or a time, like 8–12 or 30 sec.";
    if (line.name.length > MAX_LINE_TEXT || line.reps.length > 20) return "that line is too long.";
  } else {
    if (!line.text.trim()) return "type something (or remove the line).";
    if (line.text.length > MAX_LINE_TEXT) return `keep it to ${MAX_LINE_TEXT} characters or fewer.`;
  }
  return null;
}

/** The first problem with the draft, or null if it can be logged. */
export function validateDraft(d: WorkoutDraft): string | null {
  if (!d.title.trim()) return "Give the workout a title.";
  if (d.title.length > MAX_TITLE) return `The title must be ${MAX_TITLE} characters or fewer.`;
  if (wholeIn(d.duration, 1, 600) === null) return "Duration must be a whole number of minutes between 1 and 600.";
  for (const s of d.sections) {
    for (let i = 0; i < s.lines.length; i++) {
      const problem = lineProblem(s.lines[i]);
      if (problem) return `${s.base}, line ${i + 1}: ${problem}`;
    }
  }
  if (d.sections.every((s) => s.lines.length === 0)) return "Add at least one line.";
  if (workoutPlainText(fromDraft(d)).length > MAX_NOTES)
    return "This workout is too long to save. Remove a few lines or shorten descriptions.";
  return null;
}
