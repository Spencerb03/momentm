"use client";

import { useEffect, useRef, useState } from "react";
import { todayKey } from "@/lib/dates";
import { useNutrition } from "@/components/NutritionProvider";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { lookupFood } from "@/lib/data/nutrition";
import { extraFacts, goalOn, macros, normalizeBarcode, type Facts, type Food, type Meal } from "@/lib/nutrition";
import Scanner from "./Scanner";
import styles from "./nutrition.module.css";

export type Edit = { meal: Meal; food?: Food } | "goals";

export default function Editor({ edit, date, close }: { edit: Edit; date: string; close: () => void }) {
  const { log, remove, goals, setTarget } = useNutrition();
  const barcodeInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const isGoal = edit === "goals";
  const food = isGoal ? undefined : edit.food;
  const [facts, setFacts] = useState<Partial<Facts>>(food ?? (isGoal ? goalOn(goals, todayKey()) ?? {} : {}));
  const [code, setCode] = useState(food?.barcode ?? "");
  const [matched, setMatched] = useState(food?.barcode ?? "");
  const [source, setSource] = useState("");
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function lookup(raw: string) {
    setScanning(false);
    const barcode = normalizeBarcode(raw);
    setCode(barcode);
    if (!/^(?:\d{8}|\d{12,14})$/.test(barcode)) {
      setError("Enter 8, 12, 13 or 14 barcode digits.");
      return;
    }
    setBusy(true);
    setError("");
    setSource("");
    setMatched(barcode);
    try {
      const result = await lookupFood(barcode);
      setFacts(result.facts);
      setSource(result.saved ? "Saved on your account" : "Open Food Facts");
    } catch (err) {
      setFacts({});
      setError((err as Error).message);
    } finally {
      setVersion(n => n + 1);
      setBusy(false);
    }
  }

  async function run(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await action();
      close();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = {
      calories: Number(form.get("calories")), protein: Number(form.get("protein")),
      carbs: Number(form.get("carbs")), fat: Number(form.get("fat")),
    };
    if (edit === "goals") return run(() => setTarget({ ...values, effective_date: todayKey() }));
    const barcode = normalizeBarcode(code);
    if (barcode && barcode !== matched) return setError("Look up this barcode first or clear it for manual entry.");
    const name = String(form.get("name")).trim();
    const serving = String(form.get("serving")).trim();
    if (!name || !serving) return setError("Enter a food name and serving size.");
    const extras = Object.fromEntries(extraFacts.map(({ key }) => {
      const raw = form.get(key);
      return [key, raw === "" || raw == null ? null : Number(raw)];
    }));
    return run(() => log({ ...values, ...extras, name, serving, meal: edit.meal, log_date: date,
      barcode: barcode || null, servings: Number(form.get("servings")) }, food?.id));
  }

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="editor-title"
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <div className={styles.row}>
      <h2 id="editor-title">{isGoal ? "Daily nutrition goals" : food ? "Edit food" : "Add to " + edit.meal}</h2>
      <button className="btn btn-icon" aria-label="Close" disabled={busy} onClick={close}>×</button>
    </div>
    {isGoal ? <p className="muted small">Changes apply from today onward. Earlier days keep their targets.</p> :
      !food && <div className="stack-tight">
        {scanning ? <Scanner close={() => setScanning(false)} onRead={lookup} manual={() => {
            setScanning(false);
            requestAnimationFrame(() => barcodeInput.current?.focus());
          }} /> :
          <button className="btn" disabled={busy} onClick={() => setScanning(true)}>Scan barcode</button>}
        <div className={styles.row}>
          <input ref={barcodeInput} className="input" aria-label="Barcode" inputMode="numeric" placeholder="Barcode number" value={code}
            disabled={busy || scanning} onChange={e => setCode(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void lookup(code); } }} />
          <button className="btn" disabled={busy || scanning || !code.trim()} onClick={() => lookup(code)}>Look up</button>
        </div>
        <p className="small muted">Or enter the label below. Looking up a barcode replaces the fields with your saved facts or data from <a className="link-button" href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer">Open Food Facts</a>.</p>
      </div>}
    {busy && !source && matched && !food && <p role="status">Looking up {matched}…</p>}
    {source && <p className="small" role="status">{source} · Check the serving size and values before saving.</p>}
    {error && <p className="error-text" role="alert">{error}</p>}
    <form onSubmit={submit}>
      <fieldset key={version} disabled={busy || scanning} className="field stack-tight">
        {!isGoal && <>
          <label className="field">Food name<input className="input" name="name" required defaultValue={facts.name ?? ""} /></label>
          <div className="field-row">
            <label className="field">Serving size<input className="input" name="serving" required placeholder="e.g. 1 cup (240 ml)" defaultValue={facts.serving ?? ""} /></label>
            <label className="field">Servings eaten<input className="input" name="servings" type="number" step="any" min="0.001" inputMode="decimal" required defaultValue={food?.servings ?? 1} /></label>
          </div>
          <strong>Nutrition per serving</strong>
        </>}
        <div className="field-row">
          <label className="field">Calories<input className="input" name="calories" type="number" min={isGoal ? 1 : 0} step={isGoal ? 1 : "any"} inputMode={isGoal ? "numeric" : "decimal"} required defaultValue={facts.calories ?? ""} /></label>
          {macros.map(({key,label}) => <label key={key} className="field">{label} (g)
            <input className="input" name={key} type="number" inputMode="decimal" min="0" step="any" required defaultValue={facts[key] ?? ""} />
          </label>)}
        </div>
        {!isGoal && <details className={styles.details}>
          <summary>More nutrition facts <span className="muted small">(optional)</span></summary>
          <p className="small muted">Use amounts per serving. Leave unknown values blank.</p>
          <div className="field-row">
            {extraFacts.map(({ key, label, unit }) => (
              <label className="field" key={key}>{label} ({unit})
                <input className="input" type="number" name={key} min="0" step="any"
                  inputMode="decimal" defaultValue={facts[key] ?? ""} />
              </label>
            ))}
          </div>
        </details>}
        {matched && <p className="small muted">Saving remembers these facts for barcode {matched} on your account. Other entries stay unchanged.</p>}
        <button className="btn btn-primary" type="submit">{busy ? "Working…" : isGoal ? "Save goals" : food ? "Save changes" : "Log food"}</button>
        {food && <ConfirmButton label="Remove food" danger question="Remove this entry from your log?" onConfirm={() => run(() => remove(food.id))} />}
      </fieldset>
    </form>
  </dialog>;
}
