// Date helpers. MOMENTM stores days as "YYYY-MM-DD" strings ("date keys") in
// the user's LOCAL time zone. Using toISOString() would use UTC instead, which
// would move evening entries to the next day, so always go through these helpers.

/** Date → "YYYY-MM-DD" in local time. */
export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function todayKey(): string {
  return toDateKey(new Date());
}

/** "YYYY-MM-DD" → Date at local midnight. */
export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, days: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

/** Monday–Sunday week containing the given day. */
export function weekRange(key: string): { start: string; end: string } {
  const d = parseDateKey(key);
  const daysSinceMonday = (d.getDay() + 6) % 7; // getDay(): Sunday = 0
  const start = addDays(key, -daysSinceMonday);
  return { start, end: addDays(start, 6) };
}

/** "Today", "Yesterday", or e.g. "Mon, Dec 7". */
export function formatDayLabel(key: string): string {
  const today = todayKey();
  if (key === today) return "Today";
  if (key === addDays(today, -1)) return "Yesterday";
  return parseDateKey(key).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** Full date for headings, e.g. "Tuesday, December 8". */
export function formatLongDate(key: string): string {
  return parseDateKey(key).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/** Timestamp → e.g. "Dec 9, 10:15 AM" (local time). */
export function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
