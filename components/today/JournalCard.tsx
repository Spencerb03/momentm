"use client";
// Daily journal for the selected day: optional mood + free text.
// - Past days can be edited; if an entry was changed on a later day it shows
//   "Last edited <date, time>".
// - Unsaved text is kept as a draft in this browser, so switching days or
//   closing the tab doesn't lose it.

import { useEffect, useState } from "react";
import Card from "@/components/Card";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { deleteEntry, getEntry, journalError, saveEntry } from "@/lib/data/journal";
import { MAX_JOURNAL, MOODS, editedNote, isEmptyEntry, promptFor } from "@/lib/journal";
import type { JournalEntry } from "@/lib/types";

type Draft = { body: string; mood: number | null };
const draftKey = (date: string) => `momentm.journalDraft.${date}`;

function readDraft(date: string): Draft | null {
  try {
    const raw = localStorage.getItem(draftKey(date));
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

export default function JournalCard({ date }: { date: string }) {
  const [entry, setEntry] = useState<JournalEntry | null>(null);
  const [body, setBody] = useState("");
  const [mood, setMood] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<"" | "saved" | "deleted">("");

  useEffect(() => {
    getEntry(date)
      .then((e) => {
        setEntry(e);
        const draft = readDraft(date);
        setBody(draft?.body ?? e?.body ?? "");
        setMood(draft ? draft.mood : (e?.mood ?? null));
      })
      .catch((err: Error) => setError(journalError(err)))
      .finally(() => setLoaded(true));
  }, [date]);

  const savedBody = entry?.body ?? "";
  const savedMood = entry?.mood ?? null;
  const dirty = body !== savedBody || mood !== savedMood;

  function change(next: Draft) {
    setBody(next.body);
    setMood(next.mood);
    setStatus("");
    if (next.body === savedBody && next.mood === savedMood) localStorage.removeItem(draftKey(date));
    else localStorage.setItem(draftKey(date), JSON.stringify(next));
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      if (isEmptyEntry(body, mood)) {
        // Emptied out: remove the entry instead of saving a blank one.
        if (entry) await deleteEntry(date);
        setEntry(null);
        setBody("");
      } else {
        setEntry(await saveEntry(date, body.trim(), mood));
        setBody(body.trim());
      }
      localStorage.removeItem(draftKey(date));
      setStatus("saved");
    } catch (err) {
      setError(journalError(err as Error));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await deleteEntry(date);
      localStorage.removeItem(draftKey(date));
      setEntry(null);
      setBody("");
      setMood(null);
      setStatus("deleted");
    } catch (err) {
      setError(journalError(err as Error));
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    change({ body: savedBody, mood: savedMood });
  }

  const note = entry && !dirty ? editedNote(entry) : null;

  return (
    <Card title="Journal">
      {!loaded ? (
        <p className="muted small">Loading…</p>
      ) : (
        <div className="form">
          <div className="field">
            <span>Mood (optional)</span>
            <div className="mood-picker" role="group" aria-label="Mood">
              {MOODS.map((label, i) => {
                const value = i + 1;
                const on = mood === value;
                return (
                  <button
                    key={label}
                    type="button"
                    className={on ? "btn btn-small selected" : "btn btn-small"}
                    aria-pressed={on}
                    onClick={() => change({ body, mood: on ? null : value })}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="field">
            <span className="visually-hidden">Journal entry</span>
            <textarea
              className="input journal-text"
              rows={5}
              maxLength={MAX_JOURNAL}
              placeholder={promptFor(date)}
              value={body}
              onChange={(e) => change({ body: e.target.value, mood })}
            />
          </label>
          {body.length > MAX_JOURNAL - 500 && (
            <p className="muted small">
              {body.length} / {MAX_JOURNAL} characters
            </p>
          )}

          {error && (
            <p className="form-message" role="alert">
              {error}
            </p>
          )}

          <div className="card-actions">
            {dirty ? (
              <>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
                  {busy ? "Saving…" : "Save entry"}
                </button>
                <button type="button" className="btn" disabled={busy} onClick={discard}>
                  Discard
                </button>
                <span className="muted small">Unsaved changes</span>
              </>
            ) : status === "saved" ? (
              <span className="muted small">Saved ✓</span>
            ) : status === "deleted" ? (
              <span className="muted small">Entry deleted</span>
            ) : (
              note && <span className="muted small">{note}</span>
            )}
            {entry && (
              <ConfirmButton
                className="push-right"
                label="Delete entry"
                danger
                small
                disabled={busy}
                question="Delete this day's journal entry? This can't be undone."
                confirmLabel="Delete"
                onConfirm={remove}
              />
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
