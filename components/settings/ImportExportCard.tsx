"use client";
// Settings → Advanced: Import & export. Pick a kind of data, then:
// - Import: choose a CSV file → a preview lists rows ready, problems by line,
//   and days that will be overwritten → "Import" saves them. Habit names that
//   don't exist yet can be created on import (setup guessed from the values).
// - Export: download that data as a CSV in the same format (also a template).
// The rules live in lib/csvImport.ts; saving lives in lib/data/csvData.ts.

import { useRef, useState } from "react";
import Card from "@/components/Card";
import { useProfile } from "@/components/ProfileProvider";
import { usePrefs } from "@/lib/prefsStore";
import { todayKey, formatDayLabel } from "@/lib/dates";
import {
  IMPORT_KINDS,
  checkHabitLogs,
  checkJournal,
  describeNewHabit,
  missingHabits,
  placeholderHabits,
  checkWeighIns,
  checkWorkouts,
  habitLogsCsv,
  habitStartUpdates,
  journalCsv,
  weighInsCsv,
  workoutsCsv,
  type Checked,
  type HabitLogRow,
  type ImportKind,
  type JournalRow,
  type NewHabit,
  type WeighInRow,
} from "@/lib/csvImport";
import { createHabit, listHabits } from "@/lib/data/habits";
import { listLogsBetween } from "@/lib/data/logs";
import { listWorkouts } from "@/lib/data/workouts";
import { listWeighIns } from "@/lib/data/weights";
import { listEntriesBetween } from "@/lib/data/journal";
import { importHabitLogs, importJournal, importWeighIns, importWorkouts } from "@/lib/data/csvData";
import type { Habit, WorkoutInput } from "@/lib/types";

const FIRST_DAY = "2000-01-01";
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const SHOW_PROBLEMS = 8;

type Preview = {
  kind: ImportKind;
  fileName: string;
  checked: Checked<HabitLogRow | WorkoutInput | WeighInRow | JournalRow>;
  habits: Habit[];
  // Habits only: names in the file with no matching habit, and the check
  // result if they're created (rows point at placeholder ids "new:0", ...).
  newHabits: NewHabit[];
  withNew: Checked<HabitLogRow> | null;
};

export default function ImportExportCard() {
  const [kind, setKind] = useState<ImportKind>("habits");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [createNew, setCreateNew] = useState(true);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const weightUnit = usePrefs().weight_unit;
  const { reload } = useProfile();

  const info = IMPORT_KINDS.find((k) => k.kind === kind)!;

  function reset() {
    setPreview(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function onFile(file: File | undefined) {
    setDone("");
    setError("");
    setPreview(null);
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError("That file is over 2 MB. Split it into smaller files.");
      return;
    }
    setBusy(true);
    try {
      const text = await file.text();
      const today = todayKey();
      let habits: Habit[] = [];
      let checked: Preview["checked"];
      let newHabits: NewHabit[] = [];
      let withNew: Checked<HabitLogRow> | null = null;
      if (kind === "habits") {
        habits = await listHabits();
        const logs = await listLogsBetween(FIRST_DAY, today);
        checked = checkHabitLogs(text, habits, logs, today);
        newHabits = missingHabits(text, habits, today);
        if (newHabits.length)
          withNew = checkHabitLogs(text, [...habits, ...placeholderHabits(newHabits)], logs, today);
      } else if (kind === "workouts") {
        checked = checkWorkouts(text, (await listWorkouts()).map((w) => w.workout_date), today);
      } else if (kind === "weights") {
        checked = checkWeighIns(text, weightUnit, (await listWeighIns()).map((w) => w.weigh_date), today);
      } else {
        checked = checkJournal(text, (await listEntriesBetween(FIRST_DAY, today)).map((e) => e.entry_date), today);
      }
      setPreview({ kind, fileName: file.name, checked, habits, newHabits, withNew });
      setCreateNew(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that file.");
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    if (!preview) return;
    const checked = active!;
    setBusy(true);
    setError("");
    try {
      if (preview.kind === "habits") {
        let rows = checked.ready as HabitLogRow[];
        let habits = preview.habits;
        if (makingHabits) {
          // Create the missing habits, then point their rows at the real ids.
          const ids = new Map<string, string>();
          for (const [i, n] of preview.newHabits.entries()) {
            const created = await createHabit(n.input);
            ids.set(`new:${i}`, created.id);
            habits = [...habits, created];
          }
          rows = rows.map((r) => ({ ...r, habit_id: ids.get(r.habit_id) ?? r.habit_id }));
        }
        const checkbox = new Set(habits.filter((h) => h.tracking_type === "checkbox").map((h) => h.id));
        const isClear = (r: HabitLogRow) => r.value === 0 && checkbox.has(r.habit_id);
        await importHabitLogs(
          rows.filter((r) => !isClear(r)),
          rows.filter(isClear),
          habitStartUpdates(rows, habits),
        );
      } else if (preview.kind === "workouts") {
        await importWorkouts(checked.ready as WorkoutInput[], checked.replacedDays);
      } else if (preview.kind === "weights") {
        await importWeighIns(checked.ready as WeighInRow[]);
        await reload();
      } else {
        await importJournal(checked.ready as JournalRow[]);
      }
      const n = checked.ready.length;
      const made = makingHabits ? preview.newHabits.length : 0;
      setDone(
        `Imported ${n} ${n === 1 ? "row" : "rows"} of ${IMPORT_KINDS.find((k) => k.kind === preview.kind)!.label.toLowerCase()}` +
          (made ? ` and created ${made} new ${made === 1 ? "habit" : "habits"}.` : "."),
      );
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't import.");
    } finally {
      setBusy(false);
    }
  }

  async function exportCsv() {
    setBusy(true);
    setError("");
    setDone("");
    try {
      const today = todayKey();
      let text: string;
      if (kind === "habits")
        text = habitLogsCsv(await listHabits(), await listLogsBetween(FIRST_DAY, today));
      else if (kind === "workouts") text = workoutsCsv(await listWorkouts());
      else if (kind === "weights") text = weighInsCsv(await listWeighIns(), weightUnit);
      else text = journalCsv(await listEntriesBetween(FIRST_DAY, today));
      const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `momentm-${info.label.toLowerCase().replace(/[^a-z]+/g, "-")}-${today}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't export.");
    } finally {
      setBusy(false);
    }
  }

  // With "create missing habits" on, the preview shows the result as if they existed.
  const makingHabits = !!preview?.withNew && createNew;
  const active = makingHabits ? preview!.withNew! : preview?.checked;
  const c = active;
  const replaced = c?.replacedDays ?? [];

  return (
    <Card id="setting-import-export" title="Import & export">
      <p className="small">
        Add past data from a CSV file (for example from Excel or Google Sheets), or download your data as a CSV.
      </p>

      <label className="field csv-kind">
        <span>Data</span>
        <select
          className="input"
          value={kind}
          disabled={busy}
          onChange={(e) => {
            setKind(e.target.value as ImportKind);
            reset();
            setDone("");
            setError("");
          }}
        >
          {IMPORT_KINDS.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.label}
            </option>
          ))}
        </select>
      </label>

      <div className="csv-format small">
        <p>
          <strong>Columns:</strong> <code>{info.columns.join(", ")}</code>
        </p>
        <p className="muted">
          {info.help} Dates: 2026-12-01 or 12/1/2026. Tip: export first to get a file with the right columns.
        </p>
      </div>

      <div className="card-actions">
        <label className={busy ? "btn btn-primary disabled" : "btn btn-primary"}>
          Choose CSV file…
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="visually-hidden"
            disabled={busy}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
        <button type="button" className="btn" disabled={busy} onClick={exportCsv}>
          Download {info.label.toLowerCase()} CSV
        </button>
      </div>

      {busy && !preview && <p className="muted small">Working…</p>}
      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}
      {done && (
        <div className="reset-result" role="status">
          <p className="small">
            <strong>{done}</strong> Open Today, Workouts, or Progress to see it.
          </p>
        </div>
      )}

      {preview && c && (
        <div className="csv-preview" role="group" aria-label="Import preview">
          <p className="small">
            <strong>{preview.fileName}</strong>
          </p>
          {c.fileError ? (
            <p className="form-message" role="alert">
              {c.fileError}
            </p>
          ) : (
            <>
              <p className="small">
                {c.ready.length} {c.ready.length === 1 ? "row" : "rows"} ready to import
                {c.problems.length > 0 && ` · ${c.problems.length} with problems (they'll be skipped)`}
                {c.duplicates > 0 &&
                  ` · ${c.duplicates} repeated ${c.duplicates === 1 ? "day" : "days"} (the last row was used)`}
              </p>

              {preview.newHabits.length > 0 && (
                <div className="csv-new-habits small">
                  <label className="order-check">
                    <input type="checkbox" checked={createNew} onChange={(e) => setCreateNew(e.target.checked)} />
                    <strong>
                      Create {preview.newHabits.length} missing{" "}
                      {preview.newHabits.length === 1 ? "habit" : "habits"}
                    </strong>
                  </label>
                  <ul>
                    {preview.newHabits.map((n) => (
                      <li key={n.input.name}>
                        <strong>{n.input.name}</strong>: {describeNewHabit(n.input)} ({n.rows}{" "}
                        {n.rows === 1 ? "row" : "rows"})
                      </li>
                    ))}
                  </ul>
                  <p className="muted">
                    {createNew
                      ? "Goals are a best guess from the file. Change them on the Habits page any time."
                      : "Their rows will be skipped. Create the habits on the Habits page first to import them."}
                  </p>
                </div>
              )}

              {replaced.length > 0 && (
                <div className="csv-overwrite small" role="alert">
                  <strong>Heads up: this will overwrite existing data.</strong>{" "}
                  {replaced.length} {replaced.length === 1 ? "day already has" : "days already have"}{" "}
                  {info.label.toLowerCase()}
                  {preview.kind === "workouts"
                    ? ". All workouts already logged on those days will be replaced by the ones in this file"
                    : ". The values in this file will replace them"}
                  : {replaced.slice(0, 5).map(formatDayLabel).join(", ")}
                  {replaced.length > 5 && `, and ${replaced.length - 5} more`}.
                </div>
              )}

              {c.problems.length > 0 && (
                <ul className="csv-problems small">
                  {c.problems.slice(0, SHOW_PROBLEMS).map((p) => (
                    <li key={p.line}>
                      Line {p.line}: {p.message}
                    </li>
                  ))}
                  {c.problems.length > SHOW_PROBLEMS && <li>…and {c.problems.length - SHOW_PROBLEMS} more.</li>}
                </ul>
              )}
            </>
          )}
          <div className="card-actions">
            {!c.fileError && c.ready.length > 0 && (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={runImport}>
                {busy
                  ? "Importing…"
                  : `${[makingHabits && "Create habits", replaced.length > 0 && (makingHabits ? "overwrite" : "Overwrite"), "Import"].filter(Boolean).join(", ").replace(/, Import$/, " and import")} ${c.ready.length} ${c.ready.length === 1 ? "row" : "rows"}`}
              </button>
            )}
            <button type="button" className="btn" disabled={busy} onClick={reset}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}
