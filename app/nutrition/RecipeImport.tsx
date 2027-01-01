"use client";

import IngredientMatch from "./IngredientMatch";
import PasteRecipe from "./PasteRecipe";
import {useState} from "react";
import {useAuth} from "@/components/auth/AuthProvider";
import {parseRecipe,type ImportedRecipe} from "@/lib/recipeImport";
import styles from "./nutrition.module.css";

export default function RecipeImport({open,replace=false,source=""}:{replace?:boolean;source?:string;open:(data:ImportedRecipe)=>void}){
  const {session}=useAuth();
  const [url,setUrl]=useState(source);
  const [paste,setPaste]=useState(false);
  const [raw,setRaw]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [preview,setPreview]=useState<ImportedRecipe>();
  const [copied,setCopied]=useState(false);
  const prompt=`Convert this recipe to one JSON object for MOMENTM. Put the main protein first (otherwise the main ingredient). Include EVERY ingredient separately. quantity is a number for the WHOLE batch, unit is singular without a number (g, cup, tbsp, lb, piece). Each nutrition panel MUST cover the entire quantity of that ingredient in the batch, NOT one unit or one serving. Use nutrition labels or USDA estimates matching raw/cooked state. Identify estimates in the instructions. Never use the recipe total as an ingredient. Include calories in kcal and proteinContent, carbohydrateContent, fatContent in grams for each item. Optional fiberContent, sugarContent, saturatedFatContent, addedSugarContent in grams and sodiumContent in mg. Omit unknown optional values. Return JSON only. Example structure (replace with actual data):
{"name":"Example","recipeYield":4,"ingredients":[{"name":"Chicken breast (raw)","quantity":500,"unit":"g","nutrition":{"calories":600,"proteinContent":112,"carbohydrateContent":0,"fatContent":13}}],"recipeInstructions":["Step one"]}
Recipe: ${url.trim() || "[paste recipe here]"}`;
  const fmt=(value:number)=>Number(value.toFixed(2));
  async function lookup(){
    setPaste(false);setBusy(true);setPreview(undefined);setError("");
    try{
      const res=await fetch("/api/recipe",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session?.access_token},body:JSON.stringify({url:url.trim()})});
      const data=await res.json();
      if(!res.ok) throw Error(data.error);
      setPreview(data);
    }catch(err){setPaste(true);setError((err as Error).message);}
    finally{setBusy(false);}
  }
  return <details className={styles.details}>
    <summary>{replace?"Replace combined nutrition with ingredients":"Import recipe"}</summary>
    <div className="stack-tight">
      {!replace && <><label className="field">Recipe link
        <input className="input" type="url" disabled={busy} value={url} placeholder="https://…" onChange={e=>{setUrl(e.target.value);setCopied(false);setPreview(undefined);setError("");}}/>
      </label>
      <small>Try Budget Bytes, Skinnytaste or RecipeTin Eats. EatingWell and Allrecipes may require pasted text.</small>
      <button className="btn" disabled={busy || !url.trim()} onClick={lookup}>{busy?"Reading recipe…":"Read link"}</button>
      {error && paste && <p role="alert">{error}</p>}
      <details open={paste} onToggle={e=>setPaste(e.currentTarget.open)}>
        <summary>Paste recipe page text</summary>
        <PasteRecipe key={url} source={url.trim()} onRead={data=>{setError("");setPreview(data);}}/>
      </details></>}
      <details open={replace}>
        <summary>Paste from another chat</summary>
        <div className="stack-tight">
          <small>Copy the prompt with your link, send it in another chat, then paste the JSON response here.</small>
          <button className="btn" onClick={async()=>{
            try{await navigator.clipboard.writeText(prompt);setCopied(true);}
            catch{window.prompt("Copy this prompt",prompt);}
          }}>{copied?"Prompt copied":"Copy prompt"}</button>
          <textarea className="input" rows={4} aria-label="Recipe JSON" value={raw} disabled={busy} onChange={e=>{setRaw(e.target.value);setPreview(undefined);}}/>
          <button className="btn" disabled={busy || !raw.trim()} onClick={()=>{
            setError("");
            try{setPreview(parseRecipe(JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi,"")),url.trim()));}
            catch(err){setError(err instanceof SyntaxError?"Paste only the JSON response.":(err as Error).message);}
          }}>Review pasted recipe</button>
        </div>
      </details>
      {error && !paste && <p role="alert">{error}</p>}
      {preview && <div className={styles.portion}>
        <strong>{preview.name} · {preview.recipe.yieldCount} servings</strong>
        <p>Per serving · {fmt(preview.facts.calories)} cal · {fmt(preview.facts.protein)} g protein · {fmt(preview.facts.carbs)} g carbs · {fmt(preview.facts.fat)} g fat</p>
        <p className="small">Check these figures against the source. {preview.items?preview.items.length+" editable ingredients. First up: "+preview.items[0].name+".": "Use the published totals or match individual ingredients below."}</p>
        {!preview.items && !replace && <IngredientMatch key={preview.recipe.notes} source={preview.recipe.notes??""} count={preview.recipe.yieldCount} apply={items=>{
          open({...preview,items});setPreview(undefined);setUrl("");setRaw("");setCopied(false);setPaste(false);
        }}/>}
        <button className="btn btn-primary" disabled={replace && !preview.items} onClick={()=>{open(preview);setPreview(undefined);setUrl("");setRaw("");setCopied(false);setPaste(false);}}>{replace?"Replace nutrition in draft":preview.items?"Create recipe draft":"Use published totals"}</button>
      </div>}
    </div>
  </details>;
}
