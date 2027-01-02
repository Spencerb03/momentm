"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type {FoodState} from "./mealDraft";
import { todayKey } from "@/lib/dates";
import { useNutrition } from "@/components/NutritionProvider";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { lookupFood, rememberScan } from "@/lib/data/nutrition";
import { extraFacts, baseGoalOn, normalizeBarcode, type Facts, type Food, type FoodInput, type Meal } from "@/lib/nutrition";
import { catalogFacts, type CatalogFood } from "@/lib/foodCatalog";
import type { Product } from "@/lib/productSearch";
import BudgetFields from "./BudgetFields";
import Portion from "./Portion";
import Scanner from "./Scanner";
import styles from "./nutrition.module.css";

export type Edit = { meal: Meal; food?: Food } | "goals";

export default function FoodEditor({ edit, date, close, initial, scan, onDraft, catalog, product, ingredient, restored, capture, more, commit, draftStatus, exit, blocked, targetDate, move, dismiss, discard }: {
  dismiss?:()=>void;
  discard?:()=>void;
  restored?:FoodState;
  capture?:(state:FoodState)=>void;
  more?:(item:FoodInput)=>void;
  commit?:(item:FoodInput)=>Promise<void>;
  exit?:()=>void;
  draftStatus?:string;
  blocked?:boolean;
  targetDate?:string;
  move?:React.ReactNode;
  ingredient?: boolean;
  edit: Edit;
  date: string;
  close: () => void;
  initial?: FoodInput;
  catalog?: CatalogFood;
  product?: Product;
  scan?: boolean;
  onDraft?: (item: FoodInput) => void;
}) {
  const { log, remove, goals, setTarget } = useNutrition();
  const [showBarcode, setShowBarcode] = useState(!!scan || !!restored?.code);
  const barcodeInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const isGoal = edit === "goals";
  const food = isGoal ? undefined : edit.food;
  const [facts, setFacts] = useState<Partial<Facts>>(restored?.facts ?? initial ?? food ?? (isGoal ? baseGoalOn(goals, todayKey()) ?? {} : {}));
  const [code, setCode] = useState(restored?.code ?? initial?.barcode ?? food?.barcode ?? "");
  const [matched, setMatched] = useState(restored?.matched ?? initial?.barcode ?? food?.barcode ?? "");
  const [source, setSource] = useState(restored?.source??"");
  const [portion,setPortion]=useState(restored?.portion??"0");
  const [scanning, setScanning] = useState(!!scan && !restored);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [quantity, setQuantity] = useState(restored?.count ?? String(initial?.servings ?? food?.servings ?? 1));
  const [version, setVersion] = useState(0);
  useLayoutEffect(() => {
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
      if (!result.saved) {
        try {
          await rememberScan(barcode, result.facts);
        } catch {
          setError("Couldn’t save the scan to My foods. You can still log it.");
        }
      }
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
      (exit??close)();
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
    if (edit === "goals") return run(() => setTarget({ ...values, weekly_plan: JSON.parse(String(form.get("weekly_plan"))), effective_date: todayKey() }));
    const barcode = normalizeBarcode(code);
    if (barcode && barcode !== matched) return setError("Look up this barcode first or clear it for manual entry.");
    const name = String(form.get("name")).trim();
    const serving = String(form.get("serving")).trim();
    if (!name || !serving) return setError("Enter a food name and serving size.");
    const extras = Object.fromEntries(extraFacts.map(({ key }) => {
      const raw = form.get(key);
      return [key, raw === "" || raw == null ? null : Number(raw)];
    }));
    if(!(Number(form.get("servings"))>0 && Number.isFinite(Number(form.get("servings"))))) return setError("Enter a valid amount.");
    const item = { ...values, ...extras, ...(initial?.ingredients ? {ingredients:initial.ingredients} : {}), name, serving, meal: edit.meal, log_date: date,
      barcode: barcode || null, servings: Number(form.get("servings")) };
    if (blocked || busy) return;
    if (more && (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="another") return more(item);
    if (onDraft) return onDraft(item);
    if (commit) return run(()=>commit(item));
    return run(() => log(item, food?.id));
  }

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="editor-title"
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <header className={styles.editorHeader}>
      {!isGoal && !food && (
        <button type="button" className={styles.back} aria-label="Back" disabled={busy} onClick={close}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 12H4m7-7-7 7 7 7" />
          </svg>
        </button>
      )}
      <h2 id="editor-title">{isGoal ? "Nutrition goals" : food ? "Edit food" : ingredient ? "Recipe ingredient" :
        !initial && !source && !showBarcode ? "Enter manually" : "Add to " + edit.meal}</h2>
      {(isGoal || food || exit) && <button className="btn btn-icon" aria-label="Close" disabled={busy} onClick={exit??close}>×</button>}
    </header>
    {targetDate && <div className={styles.row}><small>{targetDate} · {draftStatus || "New food"}</small>
      {dismiss && <button className="link-button small" onClick={dismiss}>Dismiss</button>}{move}</div>}
    {isGoal ? <p className="muted small">Changes apply from today onward. Earlier days keep their targets.</p> :
      !food && !initial && !source && <>
        {scanning && <Scanner close={close} onRead={lookup} manual={() => {
          setScanning(false);
          requestAnimationFrame(() => barcodeInput.current?.focus());
        }} />}
        {showBarcode && <div className={styles.row}>
          <input ref={barcodeInput} className="input" aria-label="Barcode" inputMode="numeric" placeholder="Barcode number" value={code}
            disabled={busy || scanning} onChange={e => setCode(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void lookup(code); } }} />
          <button className="btn" disabled={busy || scanning || !code.trim()} onClick={() => lookup(code)}>Look up</button>
        </div>}
      </>}
    {busy && !source && matched && !food && <p role="status">Looking up {matched}…</p>}
    {source && <p className="small" role="status">{source === "Open Food Facts" ? <a className="link-button" href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer">{source}</a> : source} · Check the label before saving.</p>}
    {error && <p className="error-text" role="alert">{error}</p>}
    <form onSubmit={submit}>
      {product && <p className="small muted">
        {product.fdcId ? <a className="link-button" href={`https://fdc.nal.usda.gov/food-details/${product.fdcId}/nutrients`} target="_blank" rel="noreferrer">USDA branded foods · 2026</a> :
          <><a className="link-button" href="https://caloaiapp.com/coach-score-index" target="_blank" rel="noreferrer">Snackly 2026</a>
            {product.verified ? " · Restaurant nutrition guide" : " · Estimate. Check the current menu for changes."}</>}
      </p>}
      {catalog && <div className="stack-tight">
        <label className="field">USDA portion
          <select className="input" disabled={busy} value={portion} onChange={e => {
            setPortion(e.target.value);
            setFacts(catalogFacts(catalog, Number(e.target.value)));
            setVersion(n => n + 1);
          }}>
            {catalog[3].map((_, i) => <option key={i} value={i}>{catalogFacts(catalog, i).serving}</option>)}
            <option value={catalog[3].length}>100 g</option>
          </select>
        </label>
        <p className="small muted">Choosing a portion reloads the <a className="link-button" href={`https://fdc.nal.usda.gov/food-details/${catalog[0]}/nutrients`} target="_blank" rel="noreferrer">USDA nutrition facts</a>.</p>
      </div>}
      <fieldset key={version} disabled={busy || scanning} className="field stack-tight">
        {isGoal ? <BudgetFields goal={baseGoalOn(goals,todayKey())}/> : <Portion restored={version===0?restored:undefined} changed={capture && !busy && !scanning ?
          state=>capture({...state,matched,source,code,portion}) : undefined} manual={!food && !initial && !source} facts={facts} count={quantity} setCount={setQuantity} barcode={matched} />}
        {!isGoal && <button className="btn btn-primary" type="submit" disabled={blocked}>{busy ? "Working…" : ingredient ? "Update recipe draft" : onDraft ? (more?"Add & review meal":"Update meal draft") : food ? "Save changes" : "Log food"}</button>}
        {more && <button className="btn" type="submit" value="another" disabled={blocked}>Add another</button>}
        {!food && !initial && !isGoal && !showBarcode && <button type="button" className={styles.barcodeLink}
          onClick={() => {
            setShowBarcode(true);
            requestAnimationFrame(() => barcodeInput.current?.focus());
          }}>Enter barcode number</button>}
        {discard && <ConfirmButton label="Discard food" small question="Discard changes to this food?" confirmLabel="Discard" onConfirm={discard}/>}
        {food && <ConfirmButton label="Remove food" danger question="Remove this entry from your log?" onConfirm={() => run(() => remove(food.id))} />}
      </fieldset>
    </form>
  </dialog>;
}
