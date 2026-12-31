// Planned workouts → an iCalendar (.ics) feed that phone calendars subscribe
// to (Apple Calendar, Google Calendar, Outlook). Pure functions, no database.
//
// Rules:
// - One event per plan. Repeating plans become a weekly rule (RRULE) on their
//   weekdays; skipped days are left out (EXDATE).
// - Times are "floating" (no time zone): 6:30 PM shows as 6:30 PM wherever
//   the phone is, which matches how the app shows plans.
// - Events last the plan's duration (1 hour when it has none). Plans without
//   a start time ("any time that day") stay in MOMENTM only and are left out.
// - The event id (UID) is the plan id, so edits update the same event.

import { planLabel, formatDuration } from "./workouts";
import { planTime } from "./schedule";
import type { Activity } from "./types";

export type FeedPlan = {
  id: string;
  event_title?:string;
  activity: Activity;
  setting?: "indoor" | "outdoor" | null;
  duration_minutes: number | null;
  note: string | null;
  plan_date: string | null;
  weekdays: number[] | null;
  start_date: string;
  start_time: string | null;
  updated_at: string;
};
export type FeedSkip = { plan_id: string; skip_date: string };

const DAY_CODES = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]; // 0 = Monday
export const DEFAULT_EVENT_MINUTES = 60;

/** Text value escaping (RFC 5545 §3.3.11). */
export function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Splits lines longer than 75 bytes (continuation lines start with a space). */
export function foldLine(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    if (bytes + size > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += size;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const hms = (d: Date) => `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`;

/** "2026-12-21" (+ "18:30") as a UTC-field Date, used only for calendar math. */
function at(date: string, time = "00:00"): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, h, min));
}

/** 0 = Monday … 6 = Sunday. */
const weekday = (d: Date) => (d.getUTCDay() + 6) % 7;

/** First date on or after start_date that falls on one of the weekdays. */
export function firstOccurrence(start: string, weekdays: number[]): string | null {
  if (weekdays.length === 0) return null;
  const d = at(start);
  for (let i = 0; i < 7; i++) {
    if (weekdays.includes(weekday(d))) return d.toISOString().slice(0, 10);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return null;
}

/** "Run (45 min)" / "Strength training · Leg day (1 h)". */
export function eventTitle(p: Pick<FeedPlan, "setting" | "activity" | "duration_minutes" | "note">): string {
  const name = planLabel(p);
  const base = p.note ? `${name} · ${p.note}` : name;
  return p.duration_minutes ? `${base} (${formatDuration(p.duration_minutes)})` : base;
}

function stamp(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "19700101T000000Z" : `${ymd(d)}T${hms(d)}Z`;
}

function planEvent(p: FeedPlan, skips: FeedSkip[]): string[] | null {
  const time = planTime(p);
  const first = p.plan_date ?? (p.weekdays ? firstOccurrence(p.start_date, p.weekdays) : null);
  if (!first || !time) return null;

  const start = at(first, time);
  const lines = [
    "BEGIN:VEVENT",
    `UID:${p.id}@momentm`,
    `DTSTAMP:${stamp(p.updated_at)}`,
    `LAST-MODIFIED:${stamp(p.updated_at)}`,
    `SUMMARY:${escapeText(p.event_title||eventTitle(p))}`,
  ];
  const end = new Date(start.getTime() + (p.duration_minutes ?? DEFAULT_EVENT_MINUTES) * 60_000);
  lines.push(`DTSTART:${ymd(start)}T${hms(start)}`, `DTEND:${ymd(end)}T${hms(end)}`);
  if (!p.plan_date && p.weekdays) {
    const days = [...new Set(p.weekdays)].sort().map((d) => DAY_CODES[d]).filter(Boolean);
    lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${days.join(",")}`);
    const skipped = skips
      .filter((s) => s.plan_id === p.id && s.skip_date >= first)
      .map((s) => s.skip_date)
      .sort();
    for (const date of [...new Set(skipped)]) {
      const d = at(date, time);
      lines.push(`EXDATE:${ymd(d)}T${hms(d)}`);
    }
  }
  lines.push("DESCRIPTION:Planned in MOMENTM", "TRANSP:OPAQUE", "END:VEVENT");
  return lines;
}

/** The whole calendar file (CRLF line endings, as the standard requires). */
export function buildCalendar(plans: FeedPlan[], skips: FeedSkip[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MOMENTM//Workout schedule//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:MOMENTM workouts",
    // Ask calendar apps to check for changes about every hour.
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const p of plans) lines.push(...(planEvent(p, skips) ?? []));
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
