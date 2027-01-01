import type {Facts,Recipe} from "./nutrition";

export const recipeSites=["allrecipes.com","skinnytaste.com","budgetbytes.com","eatingwell.com","recipetineats.com"];
export type ImportedRecipe={name:string;recipe:Recipe;facts:Facts};

function lines(value:unknown):string {
  if(Array.isArray(value)) return value.map(lines).filter(Boolean).join("\n");
  if(value && typeof value==="object"){
    if("itemListElement" in value) return lines(value.itemListElement);
    if("text" in value) return lines(value.text);
  }
  return typeof value==="string"?value.trim():"";
}

function amount(value:unknown,unit:"g"|"mg"|"kcal"){
  const match=String(value??"").trim().match(/^(\d+(?:\.\d+)?)\s*(mg|g|grams?|milligrams?|kcal|calories?)?$/i);
  if(!match) return null;
  const n=Number(match[1]);
  if(!Number.isFinite(n) || n>1000000) return null;
  const suffix=match[2]?.toLowerCase();
  if(!suffix) return n;
  if(/cal/.test(suffix)) return unit==="kcal"?n:null;
  if(unit==="kcal") return null;
  const mg=suffix.startsWith("m");
  return unit==="mg"?(mg?n:n*1000):(mg?n/1000:n);
}

// Only accept one unambiguous yield and an explicit per-serving nutrition panel.
export function parseRecipe(input:unknown,source=""):ImportedRecipe {
  const r=input as Record<string,unknown>;
  const name=lines(r?.name).slice(0,100);
  const yieldText=Array.isArray(r?.recipeYield)?r.recipeYield[0]:r?.recipeYield;
  const count=Number(String(yieldText).trim().match(/^(?:serves\s*)?(\d+(?:\.\d+)?)(?:\s+servings?)?$/i)?.[1]);
  if(!name || !(count>0 && count<=10000)) throw Error("A recipe name and a single serving count are required.");
  const n=r.nutrition as Record<string,unknown>|undefined;
  const calories=amount(n?.calories,"kcal"),protein=amount(n?.proteinContent,"g"),
    carbs=amount(n?.carbohydrateContent,"g"),fat=amount(n?.fatContent,"g");
  if(calories===null || protein===null || carbs===null || fat===null)
    throw Error("Missing or unclear calories, protein, carbs or fat. Try the paste option below.");
  const ingredients=lines(r.recipeIngredient);
  const notes=[source,ingredients && "Ingredients\n"+ingredients].filter(Boolean).join("\n\n");
  const instructions=lines(r.recipeInstructions);
  if(notes.length+instructions.length>40000) throw Error("Please shorten the recipe.");
  const size=String(n?.servingSize??"").trim();
  const grams=/^\d+(?:\.\d+)?\s*g(rams?)?$/i.test(size)?amount(size,"g"):null;
  return {name,recipe:{yieldCount:count,grams:grams||null,notes,instructions},
    facts:{name:"Imported nutrition",serving:"1 serving",calories,protein,carbs,fat,
      sodium_mg:amount(n?.sodiumContent,"mg"),sugars:amount(n?.sugarContent,"g"),
      fiber:amount(n?.fiberContent,"g"),saturated_fat:amount(n?.saturatedFatContent,"g"),
      added_sugars:amount(n?.addedSugarContent,"g")}};
}
