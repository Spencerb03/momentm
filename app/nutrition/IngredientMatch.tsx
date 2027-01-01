"use client";

import {useState} from "react";
import {indexCatalog} from "@/lib/foodCatalog";
import {ingredientLine,matchedFood,suggest,type Index} from "@/lib/ingredientMatch";
import {totals} from "@/lib/nutrition";
import type {ImportedRecipe} from "@/lib/recipeImport";
import styles from "./nutrition.module.css";

type Match=ReturnType<typeof suggest>;
export default function IngredientMatch({source,count,apply}:{source:string;count:number;apply:(items:NonNullable<ImportedRecipe["items"]>)=>void}){
  const [text,setText]=useState(()=>source.split(/(?:^|\n)Ingredients\s*\n/i).pop()?.trim()??"");
  const [index,setIndex]=useState<Index>([]);
  const [rows,setRows]=useState<Match[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function match(){
    const lines=text.split(/\n/).map(line=>line.trim()).filter(Boolean);
    if(!lines.length || lines.length>100) return setError("Enter 1–100 ingredients, one per line.");
    setBusy(true);setError("");
    try{
      const catalog=index.length?index:indexCatalog(await (await fetch("/usda-sr-2018.json")).json());
      setIndex(catalog);
      setRows(lines.map(line=>suggest(catalog,ingredientLine(line))));
    }catch{setError("Couldn’t load the USDA catalog. Try again online.");}
    finally{setBusy(false);}
  }
  const active=rows.filter(r=>!r.skip);
  const items=active.map(matchedFood).filter(item=>item!==null);
  const sum=totals(items);
  function update(i:number,next:Match){setRows(rows.map((r,j)=>j===i?next:r));}
  return <details className={styles.details}>
    <summary>Split into editable ingredients</summary>
    <div className="stack-tight">
      <small>Keep one ingredient per line. Put the main protein first. USDA estimates replace the published totals.</small>
      <textarea className="input" rows={5} aria-label="Ingredients to match" disabled={busy} value={text} onChange={e=>{setText(e.target.value);setRows([]);}}/>
      <button className="btn" disabled={busy} onClick={match}>{busy?"Matching…":"Match ingredients"}</button>
      {error && <small role="alert">{error}</small>}
      {rows.length>0 && <>
        <small>Check each food and its total weight in grams for the batch. Tap a line to change the search.</small>
        {rows.map((r,i)=><div className={styles.match} key={i}>
          <details><summary>{r.line}</summary>
            <input className="input" aria-label={"Search for "+r.line} value={r.query} onChange={e=>update(i,suggest(index,r,e.target.value))}/>
          </details>
          <label><input type="checkbox" checked={r.skip} onChange={e=>update(i,{...r,skip:e.target.checked})}/> Skip</label>
          {!r.skip && <>
            <select className="input" aria-label={"Food for "+r.line} value={r.choice} onChange={e=>update(i,suggest(index,r,r.query,Number(e.target.value)))}>
              {!r.options.length && <option>No match · edit search above</option>}
              {r.options.map((row,j)=><option key={row[0]} value={j}>{row[1]}</option>)}
            </select>
            <input className="input" inputMode="decimal" aria-label={"Batch grams for "+r.line} placeholder="Grams" value={r.weight} onChange={e=>update(i,{...r,weight:e.target.value})}/>
          </>}
        </div>)}
        {items.length!==active.length?<small>Choose a food and enter grams for each included line.</small>:!!items.length &&
          <small>Estimated per serving · {Math.round(sum.calories/count)} cal · {Math.round(sum.protein/count)} g protein · {Math.round(sum.carbs/count)} g carbs · {Math.round(sum.fat/count)} g fat</small>}
        <button className="btn btn-primary" disabled={!items.length || items.length!==active.length || !(count>0)} onClick={()=>apply(items)}>Use {items.length} ingredients</button>
      </>}
    </div>
  </details>;
}
