"use client";
// Weight on Progress: log a weigh-in (one per day; saving the same day
// replaces it), see the latest and the change since the one before, and
// delete recent ones. The trend is in the chart above ("Weight"). The
// Profile's weight always shows the most recent weigh-in.

import { useEffect,useState } from "react";
import Card from "@/components/Card";
import { useProfile } from "@/components/ProfileProvider";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { deleteWeighIn, saveWeighIn } from "@/lib/data/weights";
import { formatDayLabel, todayKey } from "@/lib/dates";
import {
  formatChange,
  showWeight,
  toKg,
  validateWeight,
  weightSummary,
  type WeightUnit,
} from "@/lib/weight";
import type { WeighIn } from "@/lib/types";

const RECENT = 5;

export default function WeightCard({
  weighIns,
  unit,
  onChange,
}: {
  weighIns: WeighIn[];
  unit: WeightUnit;
  onChange: (next: WeighIn[]) => void;
}) {
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);
  useEffect(()=>{
    if(new URLSearchParams(window.location.search).has("weight"))document.querySelector(".weight-form")?.scrollIntoView({block:"center"});
  },[]);
  const { reload } = useProfile(); // profile weight follows the latest weigh-in

  const { sorted, latest, previous, change } = weightSummary(weighIns, unit);
  const replacing = weighIns.some((w) => w.weigh_date === date);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const problem = validateWeight(text, unit, date, today);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      const saved = await saveWeighIn(date, toKg(Number(text), unit));
      onChange([...weighIns.filter((w) => w.weigh_date !== date), saved]);
      await reload().catch(() => {});
      setText("");
      setDate(today);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(w: WeighIn) {
    setError("");
    try {
      await deleteWeighIn(w.id);
      onChange(weighIns.filter((x) => x.id !== w.id));
      await reload().catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete.");
    }
  }

  return (
    <Card title="Weight">
      {latest ? (
        <p className="weight-latest">
          <span className="stat-value">
            {showWeight(latest.weight_kg, unit)} {unit}
          </span>
          <span className="muted small">
            {formatDayLabel(latest.weigh_date)}
            {change !== null &&
              previous &&
              ` · ${formatChange(change, unit)} since ${formatDayLabel(previous.weigh_date)}`}
          </span>
        </p>
      ) : (
        <p className="muted small">
          No weigh-ins yet. Log one below; the chart above can show the trend.
        </p>
      )}

      <form className="weight-form" onSubmit={save} noValidate>
        <label className="field">
          Date
          <input
            className="input"
            type="date"
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="field">
          Weight ({unit})
          <input
            className="input"
            type="number"
            inputMode="decimal"
            step="0.1"
            placeholder={unit === "lb" ? "e.g. 180.4" : "e.g. 81.8"}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {replacing ? "Update" : "Log weight"}
        </button>
      </form>
      {replacing && (
        <p className="muted small">
          You already logged this day; saving replaces it.
        </p>
      )}
      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}

      {sorted.length > 0 && (
        <>
          <ul className="weight-list">
            {(showAll ? sorted : sorted.slice(0, RECENT)).map((w) => (
              <li key={w.id}>
                <span>{formatDayLabel(w.weigh_date)}</span>
                <span className="weight-list-value">
                  {showWeight(w.weight_kg, unit)} {unit}
                </span>
                <ConfirmButton
                  label="Delete"
                  question="Delete this weigh-in?"
                  confirmLabel="Delete"
                  danger
                  small
                  onConfirm={() => remove(w)}
                />
              </li>
            ))}
          </ul>
          {sorted.length > RECENT && (
            <button
              type="button"
              className="link-button small"
              onClick={() => setShowAll((s) => !s)}
            >
              {showAll ? "Show fewer" : `Show all ${sorted.length}`}
            </button>
          )}
        </>
      )}
    </Card>
  );
}
