"use client";
// Progress → Journal: one week at a time (starting on the chosen week start).
// ‹ › step between weeks; the calendar button jumps to the week of any date.

import { useEffect, useRef, useState } from "react";
import { useDrafts } from "@/components/drafts/Drafts";
import { journalUrl } from "@/lib/journalDraft";
import Link from "next/link";
import Card from "@/components/Card";
import Icon from "@/components/Icon";
import { journalError, listEntriesBetween } from "@/lib/data/journal";
import {
  addDays,
  formatDayLabel,
  formatLongDate,
  todayKey,
  weekRange,
  weekSpanLabel,
} from "@/lib/dates";
import { MOODS, editedNote, preview } from "@/lib/journal";
import type { JournalEntry } from "@/lib/types";

export default function JournalWeek() {
  const today = todayKey();
  const thisWeek = weekRange(today).start;
  const [week, setWeek] = useState(thisWeek); // first day of the shown week
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  const end = addDays(week, 6);
  const drafts = useDrafts().entries.filter(e => e.id.startsWith("journal:") && (e.content || e.conflict)
    && e.id.slice(8) >= week && e.id.slice(8) <= end);

  useEffect(() => {
    let cancelled = false;
    listEntriesBetween(week, addDays(week, 6))
      .then((rows) => !cancelled && setEntries(rows))
      .catch((err: Error) => !cancelled && setError(journalError(err)));
    return () => {
      cancelled = true;
    };
  }, [week]);

  function go(start: string) {
    setEntries(null);
    setWeek(start);
  }

  function openPicker() {
    const input = picker.current;
    if (!input) return;
    // showPicker opens the browser's calendar; older browsers just focus the field.
    try {
      input.showPicker();
    } catch {
      input.focus();
    }
  }

  const label =
    week === thisWeek
      ? "This week"
      : week === addDays(thisWeek, -7)
        ? "Last week"
        : `${formatLongDate(week)} – ${formatLongDate(end)}`;

  const moods = (entries ?? [])
    .map((e) => e.mood)
    .filter((m): m is number => m !== null);
  const avg = moods.length
    ? moods.reduce((a, b) => a + b, 0) / moods.length
    : null;

  return (
    <section>
      <h2 className="group-title">Journal</h2>

      <div className="date-switcher">
        <button
          type="button"
          className="btn btn-icon"
          aria-label="Previous week"
          onClick={() => go(addDays(week, -7))}
        >
          ‹
        </button>
        <div className="date-label">
          <strong>{label}</strong>
          <span className="muted small">
            {week === thisWeek || week === addDays(thisWeek, -7)
              ? `${formatLongDate(week)} – ${formatLongDate(end)}`
              : weekSpanLabel()}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-icon"
          aria-label="Next week"
          disabled={week >= thisWeek}
          onClick={() => go(addDays(week, 7))}
        >
          ›
        </button>
        <span className="calendar-pick">
          <button
            type="button"
            className="btn btn-icon"
            aria-label="Pick a date"
            title="Pick a date"
            onClick={openPicker}
          >
            <Icon name="today" size={18} />
          </button>
          <input
            ref={picker}
            type="date"
            className="calendar-input"
            tabIndex={-1}
            aria-hidden="true"
            max={today}
            value=""
            onChange={(e) =>
              e.target.value && go(weekRange(e.target.value).start)
            }
          />
        </span>
        {week !== thisWeek && (
          <button
            type="button"
            className="link-button small"
            onClick={() => go(thisWeek)}
          >
            Back to this week
          </button>
        )}
        {entries && entries.length > 0 && (
          <span className="muted small push-right">
            {entries.length} {entries.length === 1 ? "entry" : "entries"}
            {avg !== null &&
              ` · Avg mood: ${avg.toFixed(1)} (${MOODS[Math.round(avg) - 1]})`}
          </span>
        )}
      </div>

      {drafts.length > 0 && <ul className="habit-list">
        {drafts.map(d => <li key={d.id} className="habit-row">
          <div className="habit-summary">
            <strong>{formatDayLabel(d.id.slice(8))}</strong>
            <span className="badge">Draft</span>
          </div>
          <Link className="btn btn-small" href={d.conflict ? "/drafts" : journalUrl(d.id.slice(8))}>
            {d.conflict ? "Review" : "Resume"}
          </Link>
        </li>)}
      </ul>}
      {error ? (
        <p className="muted small">{error}</p>
      ) : entries === null ? (
        <p className="muted small">Loading…</p>
      ) : entries.length === 0 ? (
        <Card>
          <p>No completed journal entries this week.</p>
        </Card>
      ) : (
        <>
          <ul className="habit-list">
            {entries.map((e) => {
              const note = editedNote(e);
              return (
                <li key={e.id} className="habit-row">
                  <div className="habit-summary">
                    <span className="habit-name">
                      {formatDayLabel(e.entry_date)}
                      {e.mood !== null && (
                        <span className="muted small">
                          {" "}
                          · {MOODS[e.mood - 1]}
                        </span>
                      )}
                    </span>
                    {e.body && (
                      <span className="small journal-preview">
                        {preview(e.body)}
                      </span>
                    )}
                    {note && <span className="muted small">{note}</span>}
                  </div>
                  <div className="row-actions">
                    <Link
                      href={journalUrl(e.entry_date)}
                      className="btn btn-small"
                    >
                      Open
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
