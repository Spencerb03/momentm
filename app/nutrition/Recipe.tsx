"use client";

import {quantity,displayQuantity} from "@/lib/foodQuantity";
import { useState } from "react";
import Image from "next/image";
import { macros, recipeServing, type Recipe, type FoodInput, type NutritionTotals } from "@/lib/nutrition";
import styles from "./nutrition.module.css";

const fmt = (n:number) => n.toLocaleString("en-US",{maximumFractionDigits:2});
export const emptyRecipe = (): Recipe => ({yieldCount:1, grams:null});

export function RecipeFacts({sum, factor, label}: {sum:NutritionTotals; factor:number; label:string}) {
  return <div className={styles.portion} aria-live="polite">
    <div className={styles.row}><strong>{label}</strong><strong>{fmt(sum.calories*factor)} cal</strong></div>
    <p className="small">{macros.map(({key,label}) => label+" "+fmt(sum[key]*factor)+" g").join(" · ")}</p>
  </div>;
}

function Photo({src}:{src:string}) {
  return <Image src={src} alt="Recipe" width={480} height={270} unoptimized className={styles.recipePhoto}/>;
}

export function RecipeFields({recipe,update,photoBusy}:{
  recipe:Recipe; update:(recipe:Recipe)=>void; photoBusy:(busy:boolean)=>void;
}) {
  const batch = recipe.batchGrams !== undefined;
  const [weight,setWeight] = useState(String((batch ? recipe.batchGrams : recipe.grams) ?? ""));
  const [photoError,setPhotoError] = useState("");
  function changeWeight(count:number, value:string, whole:boolean) {
    setWeight(value);
    const input = value ? Number(value) : null;
    update({...recipe,yieldCount:count,batchGrams:whole ? input : undefined,
      grams:input == null ? null : +(input/(whole ? count || 1 : 1)).toFixed(6)});
  }
  async function photo(file:File) {
    photoBusy(true);
    setPhotoError("");
    const url = URL.createObjectURL(file);
    try {
      const img = new window.Image();
      img.src=url;
      await img.decode();
      const canvas=document.createElement("canvas");
      const scale=Math.min(1,640/Math.max(img.width,img.height));
      canvas.width=Math.max(1,Math.round(img.width*scale));
      canvas.height=Math.max(1,Math.round(img.height*scale));
      canvas.getContext("2d")!.drawImage(img,0,0,canvas.width,canvas.height);
      update({...recipe,photo:canvas.toDataURL("image/jpeg",0.78)});
    } catch {setPhotoError("Couldn’t read this photo. Try a JPEG or PNG.");}
    finally {URL.revokeObjectURL(url); photoBusy(false);}
  }
  return <>
    <label className="field">Servings per batch
      <input className="input" type="number" min="0.001" step="any" inputMode="decimal" value={recipe.yieldCount || ""}
        onChange={e=>changeWeight(Number(e.target.value),weight,batch)} />
    </label>
    <div className={styles.actions}>
      <label className="field">Weight (optional)
        <select className="input" value={batch?"batch":"serving"} onChange={e=>{
          const whole=e.target.value==="batch";
          const value = recipe.grams ? String(+(recipe.grams*(whole ? recipe.yieldCount || 1 : 1)).toFixed(6)) : "";
          changeWeight(recipe.yieldCount,value,whole);
        }}><option value="serving">Per serving</option><option value="batch">Full batch</option></select>
      </label>
      <label className="field">{batch?"Cooked batch (g)":"Serving size (g)"}
        <input className="input" type="number" min="0.001" step="any" inputMode="decimal" placeholder={batch?"e.g. 1200":"e.g. 300"} value={weight}
          onChange={e=>changeWeight(recipe.yieldCount,e.target.value,batch)} />
      </label>
    </div>
    <p className="muted small">{recipe.grams && recipe.yieldCount > 0 ? `1 serving = ${fmt(recipe.grams)} g` : "Enter a weight to log your portion in grams."}</p>
    <details className={styles.details}>
      <summary>Photo, notes &amp; cooking details</summary>
      <div className="stack-tight">
        {recipe.photo && <><Photo src={recipe.photo}/><button className="btn" onClick={()=>update({...recipe,photo:undefined})}>Remove photo</button></>}
        <label className="field">Photo<input type="file" accept="image/*" onChange={e=>{
          const file=e.target.files?.[0]; if(file) void photo(file); e.target.value="";
        }}/></label>
        {photoError && <p role="alert">{photoError}</p>}
        <div className={styles.actions}>
          {(["prep","cook"] as const).map(key=><label key={key} className="field">{key==="prep"?"Prep":"Cook"} (min)
            <input type="number" min="0" inputMode="numeric" className="input" value={recipe[key]??""}
              onChange={e=>update({...recipe,[key]:e.target.value?Math.max(0,Number(e.target.value)):undefined})}/>
          </label>)}
        </div>
        {(["instructions","notes"] as const).map(key=><label key={key} className="field">{key==="notes"?"Notes":"Instructions"}
          <textarea className="input" rows={3} value={recipe[key]??""} onChange={e=>update({...recipe,[key]:e.target.value})}/>
        </label>)}
      </div>
    </details>
  </>;
}

export function RecipeReview({recipe,items,name,onLog}:{
  recipe:Recipe; items:FoodInput[]; name:string;
  onLog:(item:FoodInput)=>void;
}) {
  const [whole,setWhole]=useState(false);
  const [grams,setGrams]=useState(!!recipe.grams);
  const [amount,setAmount]=useState(String(recipe.grams??1));
  const portion=quantity(amount)/(grams ? recipe.grams || 1 : 1);
  const food=recipeServing(items,recipe,name);
  return <>
    {recipe.photo && <Photo src={recipe.photo}/>}
    <div className={styles.actions}>
      <button className={whole?"btn":"btn btn-primary"} aria-pressed={!whole} onClick={()=>setWhole(false)}>Per serving</button>
      <button className={whole?"btn btn-primary":"btn"} aria-pressed={whole} onClick={()=>setWhole(true)}>Full recipe</button>
    </div>
    <RecipeFacts sum={food} factor={whole?recipe.yieldCount:1} label={whole?`${fmt(recipe.yieldCount)} servings`:food.serving}/>
    <details className={styles.details}>
      <summary>Ingredients ({items.length})</summary>
      {items.map((f,i)=><p key={i}>{f.name} · {fmt(f.servings/(whole?1:recipe.yieldCount))} × {f.serving}</p>)}
    </details>
    {(recipe.instructions || recipe.notes || recipe.prep != null || recipe.cook != null) && <details className={styles.details}>
      <summary>Cooking details &amp; notes</summary>
      <p>{recipe.prep != null && `Prep ${recipe.prep} min `}{recipe.cook != null && `Cook ${recipe.cook} min`}</p>
      <p style={{whiteSpace:"pre-wrap"}}>{recipe.instructions}</p>
      <p style={{whiteSpace:"pre-wrap"}}>{recipe.notes}</p>
    </details>}
    <div className={styles.actions}>
      <label className="field">Amount eaten<input className="input" type="text" placeholder="e.g. 3/4"
        value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <label className="field">Unit<select className="input" value={grams?"g":"servings"} disabled={!recipe.grams} onChange={e=>{
        const weight=e.target.value==="g";
        setAmount(displayQuantity(portion*(weight?recipe.grams || 1:1)));
        setGrams(weight);
      }}><option value="servings">Servings</option>{recipe.grams && <option value="g">Grams</option>}</select></label>
    </div>
    {portion>0 && <RecipeFacts sum={food} factor={portion} label={fmt(portion)+(portion===1?" serving":" servings")}/>}
    <button className="btn btn-primary" disabled={!(portion>0 && Number.isFinite(portion))} onClick={()=>onLog({
      ...food, barcode:null, meal:items[0].meal, log_date:items[0].log_date, servings:portion,
    })}>Log recipe</button>
  </>;
}
