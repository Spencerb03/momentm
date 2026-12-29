"use client";
// Settings → Reset data: permanently erase all tracked data and history
// (habits and logs, workouts, plans, challenges, journal, reviews, weigh-ins).
// The account, profile, and settings stay. Two steps: open the confirm panel,
// then type RESET to unlock the button.

import { useState } from "react";
import { useNutrition } from "@/components/NutritionProvider";
import Link from "next/link";
import Card from "@/components/Card";
import { RESET_TABLES, RESET_WORD, resetAllData, type ResetResult } from "@/lib/data/reset";

export default function ResetDataCard() {
  const { refresh } = useNutrition();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ResetResult | null>(null);
  const [error, setError] = useState("");

  const unlocked = typed.trim() === RESET_WORD;

  async function reset() {
    setBusy(true);
    setError("");
    try {
      setResult(await resetAllData());
      refresh();
      setOpen(false);
      setTyped("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reset.");
    } finally {
      setBusy(false);
    }
  }

  const total = result?.deleted.reduce((sum, d) => sum + d.count, 0) ?? 0;

  return (
    <Card id="setting-reset" title="Reset data">
      <p className="small">
        Permanently erase all your tracked data and history to start fresh:{" "}
        {RESET_TABLES.map((t) => t.label).join(", ")}.
      </p>
      <p className="muted small">
        Your account, profile, theme, layout, and preferences are kept. This can&apos;t be undone.
      </p>

      {result && (
        <div className={result.failed.length ? "reset-result failed" : "reset-result"} role="status">
          {result.failed.length === 0 ? (
            <p className="small">
              <strong>All data erased.</strong>{" "}
              {total === 0
                ? "There was nothing to delete."
                : result.deleted
                    .filter((d) => d.count > 0)
                    .map((d) => `${d.count} ${d.label}`)
                    .join(" · ")}
            </p>
          ) : (
            <>
              <p className="small">
                <strong>Some data couldn&apos;t be erased.</strong> Try again; anything already deleted stays
                deleted.
              </p>
              <ul className="small">
                {result.failed.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </>
          )}
          <Link href="/today" className="btn btn-small">
            Go to Today
          </Link>
        </div>
      )}

      {open ? (
        <div className="reset-confirm" role="group" aria-label="Confirm reset">
          <label className="field">
            <span>
              Type <strong>{RESET_WORD}</strong> to confirm
            </span>
            <input
              className="input"
              value={typed}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(e) => setTyped(e.target.value)}
            />
          </label>
          <div className="card-actions">
            <button type="button" className="btn btn-danger" disabled={!unlocked || busy} onClick={reset}>
              {busy ? "Erasing…" : "Erase all data"}
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setTyped("");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="card-actions">
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              setOpen(true);
              setResult(null);
            }}
          >
            Reset all data…
          </button>
        </div>
      )}

      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}
    </Card>
  );
}
