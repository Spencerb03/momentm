"use client";

import {useState} from "react";
import {useAuth} from "@/components/auth/AuthProvider";
import {parseRecipe,recipeSites,type ImportedRecipe} from "@/lib/recipeImport";
import styles from "./nutrition.module.css";

export default function RecipeImport({open}:{open:(data:ImportedRecipe)=>void}){
  const {session}=useAuth();
  const [url,setUrl]=useState("");
  const [raw,setRaw]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [preview,setPreview]=useState<ImportedRecipe>();
  const [copied,setCopied]=useState(false);
  const prompt=`Convert this recipe to a single JSON object for MOMENTM. Use the recipe's published nutrition per serving, never the batch total. Do not invent missing values. If calories, protein, carbs, fat or serving count are missing, ask me before estimating. Omit unknown optional fields. Use numeric values in grams except calories in kcal and sodium in mg. Return only JSON, no Markdown. Use this shape (replace placeholders):
{"name":"title","recipeYield":number,"recipeIngredient":["quantity and ingredient"],"recipeInstructions":["step"],"nutrition":{"servingSize":"number g","calories":number,"proteinContent":number,"carbohydrateContent":number,"fatContent":number,"fiberContent":number,"sugarContent":number,"saturatedFatContent":number,"addedSugarContent":number,"sodiumContent":number}}
Recipe: ${url.trim() || "[paste recipe here]"}`;
  async function lookup(){
    setBusy(true);setPreview(undefined);setError("");
    try{
      const res=await fetch("/api/recipe",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session?.access_token},body:JSON.stringify({url:url.trim()})});
      const data=await res.json();
      if(!res.ok) throw Error(data.error);
      setPreview(data);
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  return <details className={styles.details}>
    <summary>Import recipe</summary>
    <div className="stack-tight">
      <label className="field">Recipe link
        <input className="input" type="url" disabled={busy} value={url} placeholder="https://…" onChange={e=>{setUrl(e.target.value);setCopied(false);setPreview(undefined);setError("");}}/>
      </label>
      <small>Try {recipeSites.join(", ")}. Availability depends on the page’s nutrition details.</small>
      <button className="btn" disabled={busy || !url.trim()} onClick={lookup}>{busy?"Reading recipe…":"Read link"}</button>
      <details>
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
      {error && <p role="alert">{error}</p>}
      {preview && <div className={styles.portion}>
        <strong>{preview.name} · {preview.recipe.yieldCount} servings</strong>
        <p>Per serving · {preview.facts.calories} cal · {preview.facts.protein} g protein · {preview.facts.carbs} g carbs · {preview.facts.fat} g fat</p>
        <p className="small">Check these figures against the source. Nutrition is one editable item. Ingredients go in notes and don’t count twice.</p>
        <button className="btn btn-primary" onClick={()=>{open(preview);setPreview(undefined);setUrl("");setRaw("");setCopied(false);}}>Create recipe draft</button>
      </div>}
    </div>
  </details>;
}
