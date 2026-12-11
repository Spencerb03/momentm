// Journal helpers: mood labels, daily writing prompt, edit note. Pure functions.

import { formatTimestamp, toDateKey } from "./dates";
import type { JournalEntry } from "./types";

export const MOODS = ["Rough", "Low", "Okay", "Good", "Great"]; // mood 1–5
export const MAX_JOURNAL = 5000;

export const PROMPTS = [
  "What went well today?",
  "What's one thing you're grateful for?",
  "What challenged you today, and how did you handle it?",
  "How did your body feel today?",
  "What gave you energy today? What drained it?",
  "What's one small win worth remembering?",
  "What would make tomorrow great?",
  "What did you learn today?",
  "Who made your day better?",
  "What are you proud of this week?",
];

/** The prompt for a day: stays the same all day, changes from day to day. */
export function promptFor(date: string): string {
  let hash = 0;
  for (const ch of date) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PROMPTS[hash % PROMPTS.length];
}

/** "Last edited Dec 12, 9:14 PM" when the entry was changed on a later day; else null. */
export function editedNote(entry: Pick<JournalEntry, "entry_date" | "updated_at">): string | null {
  return toDateKey(new Date(entry.updated_at)) !== entry.entry_date
    ? `Last edited ${formatTimestamp(entry.updated_at)}`
    : null;
}

/** Short preview of an entry for lists. */
export function preview(body: string, max = 140): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > max ? flat.slice(0, max - 1).trimEnd() + "…" : flat;
}

export const isEmptyEntry = (body: string, mood: number | null) => body.trim() === "" && mood === null;
