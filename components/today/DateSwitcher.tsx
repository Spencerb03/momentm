"use client";
// ← day →  control. Future days are blocked: you can't log ahead of time.

import { addDays, formatDayLabel, formatLongDate, todayKey } from "@/lib/dates";

export default function DateSwitcher({
  date,
  onChange,
}: {
  date: string;
  onChange: (date: string) => void;
}) {
  const today = todayKey();
  const isToday = date === today;

  return (
    <div className="date-switcher">
      <button
        type="button"
        className="btn btn-icon"
        aria-label="Previous day"
        onClick={() => onChange(addDays(date, -1))}
      >
        ‹
      </button>
      <div className="date-label">
        <strong>{formatDayLabel(date)}</strong>
        <span className="muted small">{formatLongDate(date)}</span>
      </div>
      <button
        type="button"
        className="btn btn-icon"
        aria-label="Next day"
        disabled={isToday}
        onClick={() => onChange(addDays(date, 1))}
      >
        ›
      </button>
      {!isToday && (
        <button type="button" className="link-button small" onClick={() => onChange(today)}>
          Back to today
        </button>
      )}
    </div>
  );
}
