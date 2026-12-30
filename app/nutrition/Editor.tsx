"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useNutrition } from "@/components/NutritionProvider";
import { listSavedFoods } from "@/lib/data/nutrition";
import { formatDayLabel, parseDateKey } from "@/lib/dates";
import { copyFood, libraryFoods, pastMeals, type LibraryFood, type PastMeal } from "@/lib/foodLibrary";
import { meals, totals, type FoodInput, type Meal } from "@/lib/nutrition";
import CatalogResults from "./CatalogResults";
import type { Product } from "@/lib/productSearch";
import { type CatalogFood } from "@/lib/foodCatalog";
import FoodEditor, { type Edit } from "./FoodEditor";
import styles from "./nutrition.module.css";

export type { Edit };
type Props = { edit: Edit; date: string; close: () => void };
type View = "foods" | "history" | "draft";
type Selection = { product?: Product; catalog?: CatalogFood; initial?: FoodInput; index?: number; scan?: boolean };
const calories = (value: number) => Math.round(value).toLocaleString() + " cal";

export default function Editor(props: Props) {
  const { edit } = props;
  if (edit === "goals" || edit.food) return <FoodEditor {...props} />;
  return <AddFood meal={edit.meal} date={props.date} close={props.close} />;
}

function AddFood({ meal, date, close }: Omit<Props, "edit"> & { meal: Meal }) {
  const { foods, logMeal, status } = useNutrition();
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>("foods");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [saved, setSaved] = useState<LibraryFood[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Meal | "All">(meal);
  const [draft, setDraft] = useState<FoodInput[] | null>(null);
  const [from, setFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [libraryError, setLibraryError] = useState("");

  useEffect(() => {
    if (selection) return;
    const modal = dialog.current!;
    modal.showModal();
    let active = true;
    listSavedFoods().then(items => {
      if (active) {
        setSaved(items);
        setLibraryError("");
      }
    }).catch(() => {
      if (active) setLibraryError("Saved barcodes unavailable. Showing earlier logs only.");
    });
    return () => { active = false; modal.close(); };
  }, [selection]);

  function show(next: View) {
    setView(next);
    setError("");
    setQuery("");
    dialog.current?.scrollTo(0, 0);
  }

  function copyMeal(group: PastMeal) {
    const labels = new Map(saved.map(item => [item.barcode, item]));
    setDraft(group.items.map(item => {
      // Never replace a corrected barcode with an old snapshot when relogging.
      const label = item.barcode && labels.get(item.barcode);
      const copy = copyFood(item, date, meal, item.servings);
      if (item.barcode && (!label || JSON.stringify(copyFood(label, date, meal, item.servings)) !== JSON.stringify(copy))) {
        copy.barcode = null;
      }
      return copy;
    }));
    setFrom(group.meal + " · " + formatDayLabel(group.date));
    show("draft");
  }

  async function saveMeal() {
    if (!draft?.length || busy) return;
    setBusy(true);
    setError("");
    try {
      await logMeal(draft);
      close();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const history = useMemo(() => view === "history" ? pastMeals(foods, date, category) : [],
    [view, foods, date, category]);
  const results = useMemo(() => view === "foods" ? libraryFoods(foods, saved, query) : [],
    [view, foods, saved, query]);

  const search = query.trim();
  const searchDatabase = search.length >= 2 && /[a-z]/i.test(search);

  if (selection) return <FoodEditor product={selection.product} catalog={selection.catalog} edit={{meal}} date={date} initial={selection.initial}
    scan={selection.scan} close={() => setSelection(null)}
    onDraft={draft ? item => {
      setDraft(selection.index == null ? [...draft, item] :
        draft.map((old, i) => i === selection.index ? item : old));
      setSelection(null);
      show("draft");
    } : undefined} />;

  const target = parseDateKey(date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const sum = totals(draft ?? []);

  return <dialog ref={dialog} className={view === "foods" ? `${styles.dialog} ${styles.foodPicker}` : styles.dialog} aria-labelledby="add-food-title"
    onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <div className={styles.editorHeader}>
      <h2 id="add-food-title">{view === "draft" ? "Review " + meal : "Add to " + meal}</h2>
      <button className="btn btn-icon" aria-label="Close" disabled={busy} onClick={close}>×</button>
    </div>
    {!draft && <div className={styles.switcher}>
      <button aria-pressed={view === "foods"} onClick={() => show("foods")}>My foods</button>
      <button aria-pressed={view === "history"} onClick={() => show("history")}>Relog meal</button>
    </div>}
    {status && <p className="small muted">{status}</p>}
    {libraryError && <p className="small error-text">{libraryError}</p>}
    {view === "foods" && <>
      {draft && <button className="link-button" onClick={() => show("draft")}>‹ Back to meal draft</button>}
      <input type="search" className="input" placeholder="Search foods, brands or restaurants" aria-label="Search foods or barcode"
        value={query} onChange={e => setQuery(e.target.value)} />
      <div className={styles.actions}>
        <button className="btn btn-primary" onClick={() => setSelection({scan:true})}>Scan barcode</button>
        <button className="btn" onClick={() => setSelection({})}>Enter manually</button>
      </div>

      <section key={search} className={styles.foodResults} aria-label="Food results">
        {searchDatabase && results.length > 0 && <strong>My foods</strong>}
        {(results.length > 0 || !searchDatabase) && <div className={styles.results}>
          {results.map(item => <button key={item.barcode || JSON.stringify([item.name,item.serving])}
            onClick={() => setSelection({initial:copyFood(item,date,meal)})}>
            <span><strong>{item.name}</strong><small>{item.serving}</small></span>
            <span>{calories(item.calories)}</span>
          </button>)}
          {!results.length && !status && !searchDatabase && <p className="muted">{query ? "No matching foods." : "Scan a barcode or log your first food to start your library."}</p>}
        </div>}
        {searchDatabase && <CatalogResults query={search} choose={option =>
          setSelection({ catalog: option.catalog, product: option.catalog ? undefined : option, initial: copyFood(option.food, date, meal) })
        } />}
      </section>
    </>}
    {view === "history" && <>
      <label className="field">Previous meals
        <select className="input" value={category} onChange={e => setCategory(e.target.value as Meal | "All")}>
          <option value="All">All meals</option>
          {meals.map(m => <option key={m}>{m}</option>)}
        </select>
      </label>
      <p className="small muted">Choose a meal to adjust before adding it to {meal} on {target}.</p>
      <div className={styles.results}>
        {history.map(group => <button key={group.date + group.meal} onClick={() => copyMeal(group)}>
          <span><strong>{formatDayLabel(group.date)} · {group.meal}</strong>
            <small>{group.items.map(f => f.name).join(", ")}</small></span>
          <span>{calories(totals(group.items).calories)}</span>
        </button>)}
        {!history.length && !status && <p className="muted">No earlier {category === "All" ? "meals" : category.toLowerCase() + " entries"} to copy.</p>}
      </div>
    </>}
    {view === "draft" && draft && <>
      <p className="muted small">Copied from {from}. Saving adds these foods to {meal} on {target}.</p>
      <fieldset disabled={busy} className="field stack-tight">
        {draft.map((item, i) => <div key={i} className={styles.draftItem}>
          <div className={styles.row}>
            <button className="link-button" onClick={() => setSelection({initial:item, index:i})}>{item.name} · Edit</button>
            <button className="link-button small" aria-label={"Remove " + item.name} onClick={() => setDraft(draft.filter((_, j) => j !== i))}>Remove</button>
          </div>
          <p className="small muted">Per serving · {item.serving}</p>
          <div className={styles.row}>
            <label>Servings <input className="input" type="number" inputMode="decimal" min="0.001" step="any"
              aria-label={item.name + " servings"} value={item.servings || ""}
              onChange={e => setDraft(draft.map((f,j) => j === i ? {...f, servings:Number(e.target.value)} : f))} /></label>
            <span>{calories(item.calories * item.servings)}</span>
          </div>
        </div>)}
        <button className="btn" onClick={() => show("foods")}>Add another food</button>
        <div className={styles.portion} aria-live="polite">
          <div className={styles.row}>Meal total <strong>{calories(sum.calories)}</strong></div>
          <p className="small">{Math.round(sum.protein)} g protein · {Math.round(sum.carbs)} g carbs · {Math.round(sum.fat)} g fat</p>
        </div>
        {error && <p role="alert" className="error-text">{error}</p>}
        <button className="btn btn-primary" disabled={!draft.length || draft.some(f=>!(f.servings >= 0.001))}
          onClick={saveMeal}>{busy ? "Saving…" : "Log meal"}</button>
        <button className="btn" onClick={() => { setDraft(null); show("history"); }}>Discard draft</button>
      </fieldset>
    </>}
  </dialog>;
}
