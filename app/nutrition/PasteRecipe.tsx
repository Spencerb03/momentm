"use client";

import {useState} from "react";
import {parseRecipe,type ImportedRecipe} from "@/lib/recipeImport";
import styles from "./nutrition.module.css";

export function readPage(raw:string){
  const text=raw.replace(/\r/g,"").replace(/\u00a0/g," ").trim();
  const panel=text.split(/nutrition facts(?:\s*\(per serving\))?/i).find((part,i)=>i>0 && /calories/i.test(part))??text;
  const compact=panel.replace(/[|\s]+/g," ");
  const num="(\\d+(?:\\.\\d+)?)";
  function value(key:string,unit="g"){
    const before=compact.match(new RegExp("\\b"+num+" *"+unit+" *"+key+"\\b","i"))?.[1];
    const after=compact.match(new RegExp("\\b"+key+" *:? *"+num+" *"+unit+"\\b","i"))?.[1];
    return (/\b\d+ *calories\b/i.test(compact)?before:after)??"";
  }
  return {
    name:text.split("\n")[0].replace(/^#+\s*/,"").slice(0,100),
    servings:text.match(/\b(?:servings|serves|yield)\s*:?\s*(\d+)\b(?!\s*[-–])/i)?.[1]??text.match(/\b(\d+)\s+servings\b/i)?.[1]??"",
    calories:value("calories",""),protein:value("protein"),carbs:value("(?:carbs|total carbohydrate[s]?|carbohydrates?)"),fat:value("(?:total )?fat")
  };
}

export default function PasteRecipe({source,onRead}:{source:string;onRead:(data?:ImportedRecipe)=>void}){
  const [raw,setRaw]=useState("");
  const [fields,setFields]=useState(()=>readPage(""));
  const [error,setError]=useState("");
  function review(){
    try{
      const [body,panel]=raw.split(/(?:^|\n)\s*#*\s*nutrition facts\b/i);
      const [before,instructions]=body.split(/(?:^|\n)\s*#*\s*(?:directions|instructions|method)\s*:?\s*\n/i);
      const ingredients=before.split(/(?:^|\n)\s*#*\s*ingredients\s*:?\s*\n/i)[1]??before;
      const {name,servings,calories,protein,carbs,fat}=fields;
      const extra=(key:string)=>panel?.match(new RegExp(key+"\\s*:?\\s*(\\d+(?:\\.\\d+)?)\\s*(mg|g)\\b","i"))?.[0].replace(/^[^0-9]*/,"");
      onRead(parseRecipe({name,recipeYield:servings,recipeIngredient:ingredients,recipeInstructions:instructions,
        nutrition:{calories,proteinContent:protein,carbohydrateContent:carbs,fatContent:fat,
          sodiumContent:extra("sodium"),fiberContent:extra("(?:dietary )?fiber"),saturatedFatContent:extra("saturated fat"),sugarContent:extra("total sugars")}},source));
      setError("");
    }catch{setError("Check the name, serving count and all four nutrition fields.");}
  }
  return <div className="stack-tight">
    <small>Copy from the recipe title through Nutrition Facts. Paste as plain text, then check the values per serving.</small>
    <textarea className="input" aria-label="Recipe page text" rows={4} maxLength={60000} value={raw} onChange={e=>{
      setRaw(e.target.value);setFields(readPage(e.target.value));onRead();setError("");
    }}/>
    {raw && <>
      <div className={styles.actions}>
        {(Object.keys(fields) as (keyof typeof fields)[]).map(key=><label className="field" key={key}>
          {{name:"Name",servings:"Servings",calories:"Calories",protein:"Protein (g)",carbs:"Carbs (g)",fat:"Fat (g)"}[key]}
          <input className="input" inputMode={key==="name"?"text":"decimal"} value={fields[key]} onChange={e=>{setFields({...fields,[key]:e.target.value});onRead();}}/>
        </label>)}
      </div>
      {error && <small role="alert">{error}</small>}
      <button className="btn" onClick={review}>Review page text</button>
    </>}
  </div>;
}
