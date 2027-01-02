"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {useDrafts} from "@/components/drafts/Drafts";
import {mealKey,useMealDraft,useNutritionDraft,type TemplateDraft,type Selection,type MealDraft,type Matches} from "./mealDraft";
import MoveMeal from "./MoveMeal";
import type {Entry} from "@/lib/drafts";
import { useNutrition } from "@/components/NutritionProvider";
import { listSavedFoods } from "@/lib/data/nutrition";
import { formatDayLabel, parseDateKey } from "@/lib/dates";
import { copyFood, libraryFoods, pastMeals, type LibraryFood, type PastMeal } from "@/lib/foodLibrary";
import { meals, totals, type FoodInput, type Meal } from "@/lib/nutrition";
import IngredientMatch from "./IngredientMatch";
import RecipeImport from "./RecipeImport";
import {equivalentServings,quantity,displayQuantity} from "@/lib/foodQuantity";
import {scaleRecipe} from "@/lib/recipeScaling";
import {importedFoods,type ImportedRecipe} from "@/lib/recipeImport";
import { emptyRecipe, RecipeFields, RecipeReview, RecipeFacts } from "./Recipe";
import SavedMeals from "./SavedMeals";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { mealSnapshot, type SavedMeal } from "@/lib/foodLibrary";
import CatalogResults from "./CatalogResults";
import FoodEditor, { type Edit } from "./FoodEditor";
import styles from "./nutrition.module.css";

export type { Edit };
export type Start = {resume:Entry} | { template: SavedMeal } | { create: FoodInput[]; recipe?: boolean; imported?:ImportedRecipe };
type Props = { start?: Start; edit: Edit; date: string; close: () => void };
type View = "foods" | "history" | "draft" | "saved" | "preview";
const calories = (value: number) => Math.round(value).toLocaleString() + " cal";

function IngredientQuantity({value,name,change}:{value:number;name:string;change:(n:number)=>void}){
  const [raw,setRaw]=useState<string|null>(null);
  return <input className="input" type="text" aria-label={name+" quantity"} placeholder="1/2"
    value={raw??(value?displayQuantity(value):"")} onBlur={()=>setRaw(null)}
    onChange={e=>{setRaw(e.target.value);change(quantity(e.target.value));}}/>;
}

export default function Editor(props: Props) {
  const { edit } = props;
  const [resume,setResume]=useState<Entry>();
  const {entries,status}=useDrafts();
  const saved=edit!=="goals" && !props.start?entries.find(e=>e.id===mealKey(props.date,edit.meal) && e.content):undefined;
  if (edit === "goals" || edit.food) return <FoodEditor {...props} />;
  if(!props.start && !saved && status==="Checking account…") return <p role="status">Checking meal drafts…</p>;
  return <AddFood key={resume?.id} resume={setResume} savedRow={resume?undefined:saved} start={resume?{resume}:props.start} meal={edit.meal} date={props.date} close={props.close} />;
}

function AddFood({ meal: originalMeal, date, close, start,savedRow,resume }: Omit<Props, "edit"> & { meal: Meal;resume:(row:Entry)=>void;savedRow?:Entry }) {
  const { foods, logMeal, status, saveTemplate, removeTemplate, templates, mealStatus } = useNutrition();
  const {entries,discardTemplate}=useDrafts();
  const [templateRow]=useState(start && "resume" in start?start.resume:undefined);
  const restoredTemplate=templateRow?.content?.fields as TemplateDraft|undefined;
  const [swap,setSwap]=useState<number|undefined>(restoredTemplate?.swap);
  const [undo,setUndo]=useState<(()=>void)|null>(null);
  const [opening]=useState(templateRow??savedRow);
  const restored=opening?.content?.fields as MealDraft|undefined;
  const [batch]=useState(()=>restored?.batch??crypto.randomUUID());
  const [current,setCurrent]=useState<Selection|null>(restored?.current??null);
  const [matches,setMatches]=useState<Matches|undefined>(restored?.matches);
  const [notice,setNotice]=useState(!!restored);
  const [meal,setMeal] = useState(restoredTemplate?.meal??originalMeal);
  const initial = start && "template" in start ? start.template : templates.find(t=>t.id===restoredTemplate?.templateId);
  const imported=start && "create" in start?start.imported:undefined;
  const [recipe,setRecipe] = useState(restoredTemplate?.recipe ?? imported?.recipe ?? initial?.recipe ?? (start && "create" in start && start.recipe ? emptyRecipe() : null));
  const [recipes,setRecipes] = useState(!!recipe);
  const [selectedTemplate,setTemplate] = useState(initial);
  const template=selectedTemplate??(restoredTemplate?initial:undefined);
  const [building,setBuilding] = useState(!!restoredTemplate || (!!start && "create" in start));
  const [name,setName] = useState(restoredTemplate?.name ?? imported?.name ?? initial?.name ?? "");

  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>(restoredTemplate?.view??(restored?.items.length?"draft":initial ? "preview" : building ? "draft" : "foods"));
  const [selection, setSelection] = useState<Selection | null>(restoredTemplate && !restoredTemplate.inIngredient?null:restored?.current??null);
  const [saved, setSaved] = useState<LibraryFood[]>([]);
  const [query, setQuery] = useState(restored?.query??"");
  const [category, setCategory] = useState<Meal | "All">(meal);
  const [draft, setDraft] = useState<FoodInput[] | null>(() => restoredTemplate?.items??(restored?.items.length?restored.items:initial
    ? initial.items.map(f => copyFood(f,date,meal,f.servings))
    : start && "create" in start ? start.create.map(f => copyFood(f,date,meal,f.servings)) : null));
  const [from, setFrom] = useState(restored?.from??"");
  const ordinary=!start && !building && !recipe && !template;
  const foodSave=useMealDraft(templateRow?undefined:opening,{meal:originalMeal,date,items:draft??[],current,query,matches,from,batch},ordinary);
  const making=building;
  const kind=recipe?"recipe":"meal";
  const templateId=templateRow?.id??kind+":"+(template?.id??batch);
  const editing=entries.find(e=>e.id===templateId && e.content);
  const changed=making && !!(current || query || name!==(template?.name??"") || meal!==(template?.meal??originalMeal) ||
    JSON.stringify(recipe)!==JSON.stringify(template?.recipe??(recipe?emptyRecipe():null)) ||
    JSON.stringify(draft)!==JSON.stringify(template?.items.map(f=>copyFood(f,date,originalMeal,f.servings))??[]));
  const templateSave=useNutritionDraft(templateRow,{
    recipe,swap,templateId:template?.id??restoredTemplate?.templateId,name,meal,date:restoredTemplate?.date??date,
    items:draft??[],current,query,from,batch,view:view==="foods"?"foods":"draft",inIngredient:!!selection
  },making,templateId,kind,name.trim()||"Untitled "+kind,changed || !!templateRow);
  const autosave=making?templateSave:foodSave;
  const move=ordinary && savedRow?<MoveMeal row={savedRow} close={close}/>:null;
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
    if(!ordinary) setQuery("");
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

  function openTemplate(item?: SavedMeal) {
    setMeal(originalMeal);
    setTemplate(item);
    setRecipe(item?.recipe ?? (recipes ? emptyRecipe() : null));
    setName(item?.name ?? "");
    setBuilding(!item);
    setDraft(item ? item.items.map(f => copyFood(f,date,originalMeal,f.servings)) : []);
    show(item ? "preview" : "draft");
  }

  function backToList() {
    setDraft(null);
    setTemplate(undefined);
    setRecipe(null);
    setMeal(originalMeal);
    setBuilding(false);
    show("saved");
  }

  async function saveMeal(deleting = false, entry?: FoodInput) {
    if (!draft || (!deleting && !draft.length) || busy) return;
    setBusy(true);
    setError("");
    try {
      if(making) {
        templateSave.check();
        if(restoredTemplate?.templateId && !template && mealStatus) throw Error(mealStatus);
      }
      if (deleting && template) {
        await removeTemplate(template.id);
      } else if (building) {
        await saveTemplate({ name: name.trim(), meal, items: mealSnapshot(draft), recipe }, template?.id);
      } else {
        if(ordinary) autosave.check();
        await logMeal(entry ? [{...entry,meal}] : draft.map(f => copyFood(f,date,meal,f.servings)),ordinary?batch:undefined);
        if(ordinary) autosave.clear();
        // Recency is secondary. A failed timestamp update must never prompt a second insert.
        if (template) void saveTemplate({last_used: new Date().toISOString()},template.id).catch(() => {});
      }
      if(making) templateSave.clear();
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

  function choose(next:Selection){
    if((ordinary || making) && current && !window.confirm("Replace the unfinished food? Other meal items will stay.")) return;
    setCurrent(null);
    if(swap!=null && draft?.[swap]){
      const old=draft[swap];
      next={...next,index:swap};
      if(next.initial) next.initial={...next.initial,servings:equivalentServings(old.serving,old.servings,next.initial.serving)};
    }
    setSelection(next);
  }
  function keep(item:FoodInput){
    setDraft(old=>[...(old??[]),item]);
    setCurrent(null);
    setSelection(null);
    show("foods");
  }
  function updateItem(index:number,change:FoodInput|boolean){
    if(!draft) return;
    setUndo(null);
    if(recipe && building){
      if(swap===index && typeof change!=="boolean"){
        setDraft(draft.map((old,i)=>i===index?change:old));
        setRecipe({...recipe,scaling:recipe.scaling?.map((r,i)=>({...r,base:i===index?change.servings:draft[i].servings}))});
        setSwap(undefined);
        return;
      }
      const scaled=scaleRecipe(draft,recipe,index,change);
      setRecipe(scaled.recipe);
      setDraft(scaled.items);
    }else if(typeof change!=="boolean"){
      setDraft(index===draft.length?[...draft,change]:draft.map((old,i)=>i===index?change:old));
    }
  }
  function reorder(index:number,remove:boolean){
    if(!draft) return;
    setSwap(undefined);
    setUndo(remove?()=>()=>{setDraft(draft);setRecipe(recipe);setCurrent(current);setUndo(null);}:null);
    if(current?.index!=null){
      const j=current.index;
      setCurrent(j===index?null:{...current,index:j>index?j-1:j});
    }
    const order=draft.map((_,i)=>i).filter(i=>i!==index);
    if(!remove) order.unshift(index);
    setDraft(order.map(i=>draft[i]));
    if(recipe){
      const scaling=order.map((i,j)=>{
        const previous=recipe.scaling?.[i];
        if(remove && index!==0 && previous) return previous;
        return {base:draft[i].servings||1,linked:j===0 || (previous?.linked??true)};
      });
      setRecipe({...recipe,scaling});
    }
  }
  if (selection) return <FoodEditor
    restored={selection.state}
    capture={ordinary || making ? state=>{
      const valid=(making && state.code) || selection.initial || state.source || state.facts.name || state.facts.serving || state.count!=="1" ||
        Object.values(state.facts).some(v=>typeof v==="number");
      const next=valid ? {...selection,state,scan:false} : null;
      if(JSON.stringify(next)!==JSON.stringify(current)) setCurrent(next);
    }:undefined}
    targetDate={making?(recipe?"Recipe":"Saved meal"):ordinary?formatDayLabel(date):undefined} move={move}
    dismiss={notice?()=>setNotice(false):undefined}
    discard={(ordinary || making) && current && !autosave.blocked?()=>{
      setCurrent(null);
      setSelection(null);
      setNotice(false);
    }:undefined}
    draftStatus={autosave.error || (notice?"Draft restored":autosave.status)}
    blocked={(ordinary || making) && autosave.blocked}
    exit={ordinary || making?close:undefined}
    more={ordinary && selection.index==null?keep:undefined}
    commit={ordinary && !draft?async item=>{
      autosave.check();
      await logMeal([item],batch);
      autosave.clear();
    }:undefined} ingredient={!!recipe} product={selection.product} catalog={selection.catalog} edit={{meal}} date={date} initial={selection.initial}
    scan={selection.scan} close={() => {
      if(recipe && selection.index!=null){
        if(swap!=null){setCurrent(null);setSwap(undefined);}
        show("draft");
      }
      setSelection(null);
    }}
    onDraft={draft ? item => {
      setCurrent(null);
      updateItem(selection.index??draft.length,item);
      setSelection(null);
      show("draft");
    } : undefined} />;

  const target = parseDateKey(date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const sum = totals(draft ?? []);

  return <dialog ref={dialog} className={view === "foods" ? `${styles.dialog} ${styles.foodPicker}` : styles.dialog} aria-labelledby="add-food-title"
    onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <div className={styles.editorHeader}>
      <h2 id="add-food-title">{view === "preview" ? name : view === "draft" && building ? (recipe ? (template ? "Edit recipe" : "Create recipe") : template ? "Edit saved meal" : "Create meal") : view === "draft" ? "Review " + meal : recipe ? "Add ingredient" : "Add to " + meal}</h2>
      <button className="btn btn-icon" aria-label="Close" disabled={busy} onClick={close}>×</button>
    </div>
    {making && restoredTemplate?.templateId && !template && <small>{mealStatus || "Original unavailable. Saving creates a new "+kind+"."}</small>}
    {making && <small role="status">{autosave.error || (notice?"Draft restored":autosave.status)}</small>}
    {ordinary && (current || draft || autosave.error) && <div className={styles.row}>
      <small role="status">{formatDayLabel(date)} · {autosave.error || (notice?"Draft restored":autosave.status)}</small>
      {notice && <button className="link-button small" onClick={()=>setNotice(false)}>Dismiss</button>}{move}
    </div>}
    {(ordinary || making) && current && <div className={styles.row}>
      <button className="link-button" onClick={()=>setSelection(current)}>Resume {current.state?.facts.name||"unfinished food"}</button>
      <ConfirmButton small label="Discard food" question="Discard this unfinished food?" onConfirm={()=>setCurrent(null)}/>
    </div>}
    {!draft && !current && <div className={styles.switcher}>
      <button aria-pressed={view === "foods"} onClick={() => show("foods")}>My foods</button>
      <button aria-pressed={view === "saved"} onClick={() => show("saved")}>Saved meals</button>
      <button aria-pressed={view === "history"} onClick={() => show("history")}>Relog meal</button>
    </div>}
    {view === "saved" && <>
      <div className={styles.actions}>
        <button className={!recipes?"btn btn-primary":"btn"} aria-pressed={!recipes} onClick={()=>setRecipes(false)}>Meals</button>
        <button className={recipes?"btn btn-primary":"btn"} aria-pressed={recipes} onClick={()=>setRecipes(true)}>Recipes</button>
      </div>
      <SavedMeals resume={resume} key={String(recipes)} recipes={recipes} choose={openTemplate} create={() => openTemplate()} />
    </>}
    {status && <p className="small muted">{status}</p>}
    {libraryError && <p className="small error-text">{libraryError}</p>}
    {view === "foods" && <>
      {swap!=null && draft?.[swap] && <small>Replacing {draft[swap].name} · check the new amount before saving.</small>}
      {draft && <button className="link-button" onClick={() => {setSwap(undefined);show("draft");}}>‹ {ordinary ? "Review "+meal+" · "+calories(totals(draft).calories) : recipe ? "Back to recipe" : "Back to meal draft"}</button>}
      <input type="search" className="input" placeholder="Search foods, brands or restaurants" aria-label="Search foods or barcode"
        value={query} onChange={e => setQuery(e.target.value)} />
      <div className={styles.actions}>
        <button className="btn btn-primary" onClick={() => choose({scan:true})}>Scan barcode</button>
        <button className="btn" onClick={() => choose({})}>Enter manually</button>
      </div>

      <section key={search} className={styles.foodResults} aria-label="Food results">
        {searchDatabase && results.length > 0 && <strong>My foods</strong>}
        {(results.length > 0 || !searchDatabase) && <div className={styles.results}>
          {results.map(item => <button key={item.barcode || JSON.stringify([item.name,item.serving])}
            onClick={() => choose({initial:copyFood(item,date,meal)})}>
            <span><strong>{item.name}</strong><small>{item.serving}</small></span>
            <span>{calories(item.calories)}</span>
          </button>)}
          {!results.length && !status && !searchDatabase && <p className="muted">{query ? "No matching foods." : "Scan a barcode or log your first food to start your library."}</p>}
        </div>}
        {searchDatabase && <CatalogResults cache={matches} remember={setMatches} query={search} choose={option =>
          choose({ catalog: option.catalog, product: option.catalog ? undefined : option, initial: copyFood(option.food, date, meal) })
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
    {(view === "preview" || view === "draft") && draft && <>
      {building && <label className="field">{recipe ? "Recipe name" : "Meal name"}
        <input className="input" maxLength={100} placeholder={recipe?"Homemade chili":"Weekday breakfast"} value={name} disabled={busy} onChange={e=>setName(e.target.value)} />
      </label>}
      {recipe && building && <IngredientMatch source={recipe.notes??""} count={recipe.yieldCount}
        replace={draft.length>0} blocked={busy || !!current || autosave.blocked} apply={items=>{
          setDraft(items.map(item=>({...item,barcode:null,meal,log_date:date})));
          setRecipe({...recipe,scaling:undefined});
        }}/>}
      {(building || template) && <label className="field">{building ? "Usual meal" : "Log on " + target}
        <select className="input" disabled={busy} value={meal} onChange={e => setMeal(e.target.value as Meal)}>
          {meals.map(m => <option key={m} value={m}>{m}{!building && template?.meal === m ? " (usual)" : ""}</option>)}
        </select>
      </label>}
      {!building && !template && <p className="muted small">{from && <>Copied from {from}. </>}Saving adds these foods to {meal} on {target}.</p>}
      {template && view === "draft" && <p className="small muted">{building ? "Changes apply to future logs only." : "Changes apply only to this entry."}</p>}
      <fieldset disabled={busy} className={"field stack-tight "+(recipe && building?styles.recipeForm:"")}>
        {recipe && building && <RecipeFields recipe={recipe} update={value=>{setUndo(null);setRecipe(value);}} photoBusy={setBusy}/>}
        {recipe && building && draft.length===1 && draft[0].name==="Imported nutrition" && !current &&
          <RecipeImport replace source={[name,recipe.yieldCount+" servings",recipe.notes].filter(Boolean).join("\n")} open={data=>{
            if(!data.items) return;
            setDraft(importedFoods(data,meal,date));
            setRecipe({...recipe,scaling:undefined,yieldCount:data.recipe.yieldCount});
          }}/>}
        {recipe && undo && <button type="button" className="link-button" onClick={undo}>Undo ingredient removal</button>}
        {recipe && building && draft.length>1 && <p className="small muted">Checked ingredients scale with the main ingredient.</p>}
        {recipe && view === "preview" ? <RecipeReview recipe={recipe} items={draft} name={name} onLog={item=>saveMeal(false,item)}/> :
        view === "preview" ? draft.map((item,i) => <div key={i} className={styles.row}>
          <span>{item.name}<small className="muted" style={{display:"block"}}>{item.servings} × {item.serving}</small></span>
          <strong>{calories(item.calories*item.servings)}</strong>
        </div>) : recipe && building ? <div className={styles.ingredients}>
          {draft.map((item,i)=><div className={styles.ingredient} key={i}>
            {i===0?<strong className="small">Main</strong>:<label>
              <input aria-label={"Scale "+item.name+" with "+draft[0].name} type="checkbox" disabled={!!current}
                checked={recipe.scaling?.[i]?.linked??true} onChange={e=>updateItem(i,e.target.checked)}/>
            </label>}
            <div className={styles.ingredientName}>
              <button className="link-button" onClick={()=>choose({initial:item,index:i})}>{item.name}</button>
              <small>{calories(item.calories*item.servings)} · {Number((item.protein*item.servings).toFixed(1))} g protein</small>
              <button className="link-button small" onClick={()=>{setUndo(null);setSwap(i);show("foods");}}>Swap</button>
            </div>
            <label>
              <IngredientQuantity value={item.servings} name={item.name} change={servings=>updateItem(i,{...item,servings})}/>
              <small>{/^1\s/.test(item.serving)?item.serving.slice(2):"× "+item.serving}</small>
            </label>
            <div className={styles.ingredientTools}>
              <button type="button" aria-label={"Make "+item.name+" main ingredient"} aria-pressed={i===0} disabled={i===0 || !!current} onClick={()=>reorder(i,false)}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill={i===0?"currentColor":"none"} stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M12 2l3 6.5 7 1-5 5 1.2 7-6.2-3.4-6.2 3.4L7 14.5l-5-5 7-1Z"/></svg>
              </button>
              <button type="button" aria-label={"Remove "+item.name} onClick={()=>reorder(i,true)}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg>
              </button>
            </div>
          </div>)}
        </div> : draft.map((item, i) => <div key={i} className={styles.draftItem}>
          <div className={styles.row}>
            <button className="link-button" onClick={() => choose({initial:item, index:i})}>{item.name} · Edit</button>
            <button className="link-button small" aria-label={"Remove " + item.name} disabled={!!current} onClick={() => reorder(i,true)}>Remove</button>
          </div>
          <p className="small muted">{recipe?"Unit":"Per serving"} · {item.serving}</p>
          <div className={styles.row}>
            <label>{recipe?"Quantity":"Servings"} <input className="input" type="number" inputMode="decimal" min="0.001" step="any"
              aria-label={item.name + " servings"} value={item.servings || ""}
              onChange={e => updateItem(i,{...item,servings:Number(e.target.value)})} /></label>
            <span>{calories(item.calories * item.servings)}{recipe && <small style={{display:"block"}}>{Number((item.protein*item.servings).toFixed(1))} g protein</small>}</span>
          </div>
        </div>)}
        {view === "draft" && <button className="btn" onClick={() => show("foods")}>{recipe ? "Add ingredient" : draft.length ? "Add another food" : "Add food"}</button>}
        {making && recipe && <RecipeFacts sum={sum} factor={1} label="Full batch"/>}
        {recipe ? (building && recipe.yieldCount > 0 && <RecipeFacts sum={sum} factor={1/recipe.yieldCount} label="Per serving"/>) : <div className={styles.portion} aria-live="polite">
          <div className={styles.row}>Meal total <strong>{calories(sum.calories)}</strong></div>
          <p className="small">{Math.round(sum.protein)} g protein · {Math.round(sum.carbs)} g carbs · {Math.round(sum.fat)} g fat</p>
        </div>}
        {error && <p role="alert" className="error-text">{error}</p>}
        {view === "preview" && template ? <>
          {!recipe && <div className={styles.actions}>
            <button className="btn btn-primary" onClick={() => saveMeal()}>{busy ? "Adding…" : "Add"}</button>
            <button className="btn" onClick={() => show("draft")}>Edit &amp; log</button>
          </div>}
          {!recipe && <button className="btn" onClick={()=>{
            setRecipe(emptyRecipe()); setRecipes(true); setBuilding(true); setTemplate(undefined);
            setMeal(template.meal); show("draft");
          }}>Copy to new recipe</button>}
          <button className="btn" onClick={() => {if(editing) return resume(editing); setBuilding(true); setMeal(template.meal); show("draft");}}>{recipe ? (editing?"Resume recipe edit":"Edit recipe") : (editing?"Resume meal edit":"Edit saved meal")}</button>
          <button className="btn" onClick={backToList}>Back to {recipes ? "recipes" : "saved meals"}</button>
        </> : <>
          <button className="btn btn-primary" disabled={((ordinary || making) && (!!current || autosave.blocked)) || !draft.length || !!(recipe && (!(recipe.yieldCount > 0) || (recipe.grams != null && !(recipe.grams > 0)))) || (building && !name.trim()) || draft.some(f=>!(f.servings >= 0.001))}
            onClick={() => saveMeal()}>{busy ? "Saving…" : building ? (recipe ? "Save recipe" : "Save meal") : "Log meal"}</button>
          {ordinary || making ? <ConfirmButton label="Discard draft" question={making?"Discard unfinished changes? The original stays unchanged.":"Discard this entire meal draft?"} danger disabled={autosave.blocked}
            onConfirm={()=>{try{if(making && editing){if(!discardTemplate(editing)) throw Error("Couldn’t discard draft.");}else autosave.clear();close();}catch(err){setError((err as Error).message);}}}/> :
          <button className="btn" onClick={() => {
            if (template || building) backToList();
            else {setDraft(null); show("history");}
          }}>Discard draft</button>}
          {building && template && <ConfirmButton danger disabled={making && templateSave.blocked} label={recipe?"Delete recipe":"Delete saved meal"} question="Delete this item? Past logs stay unchanged." onConfirm={() => saveMeal(true)} />}
        </>}
      </fieldset>
    </>}
  </dialog>;
}
