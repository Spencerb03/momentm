import {extraFacts,type Facts,type FoodInput,type Meal,type Recipe} from "./nutrition";

export const recipeSites=["allrecipes.com","skinnytaste.com","budgetbytes.com","eatingwell.com","recipetineats.com"];
export type ImportedRecipe={name:string;recipe:Recipe;facts:Facts;items?:(Facts & {servings:number})[]};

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

// Ingredient panels cover the quantity used in the batch. Legacy panels cover one serving.
export function parseRecipe(input:unknown,source=""):ImportedRecipe {
  const r=input as Record<string,unknown>;
  const name=lines(r?.name).slice(0,100);
  const yieldText=Array.isArray(r?.recipeYield)?r.recipeYield[0]:r?.recipeYield;
  const count=Number(String(yieldText).trim().match(/^(?:serves\s*)?(\d+(?:\.\d+)?)(?:\s+servings?)?$/i)?.[1]);
  if(!name || !(count>0 && count<=10000)) throw Error("A recipe name and a single serving count are required.");
  const ingredients=lines(r.recipeIngredient);
  const notes=[source,ingredients && "Ingredients\n"+ingredients].filter(Boolean).join("\n\n");
  const instructions=lines(r.recipeInstructions);
  if(notes.length+instructions.length>40000) throw Error("Please shorten the recipe.");
  const n=r.nutrition as Record<string,unknown>|undefined;
  const size=String(n?.servingSize??"").trim();
  const grams=/^\d+(?:\.\d+)?\s*g(rams?)?$/i.test(size)?amount(size,"g"):null;
  const recipe={yieldCount:count,grams:grams||null,notes,instructions};
  if(Array.isArray(r.ingredients)){
    if(!r.ingredients.length || r.ingredients.length>200) throw Error("Provide 1–200 ingredients.");
    const items=r.ingredients.map((item,i)=>{
      const label=lines(item?.name),unit=lines(item?.unit);
      const quantity=item?.quantity;
      if(!label || !unit || typeof quantity!=="number" || !(quantity>=0.001 && quantity<=1000000))
        throw Error("Check the name, unit and quantity for ingredient "+(i+1)+".");
      const facts=panel(item.nutrition,label);
      for(const key of ["calories","protein","carbs","fat",...extraFacts.map(x=>x.key)] as const){
        const value=facts[key];
        if(value!=null) facts[key]=value/quantity;
      }
      return {...facts,name:label,serving:"1 "+unit,servings:quantity};
    });
    const facts=panelTotals(items,count);
    return {name,recipe,items,facts};
  }
  return {name,recipe,facts:panel(n,"recipe")};
}

function panelTotals(items:NonNullable<ImportedRecipe["items"]>,count:number):Facts {
  const result={name:"Batch",serving:"1 serving",calories:0,protein:0,carbs:0,fat:0};
  for(const item of items) for(const key of ["calories","protein","carbs","fat"] as const)
    result[key]+=item[key]*item.servings/count;
  return result;
}

export function importedFoods(data:ImportedRecipe,meal:Meal,date:string):FoodInput[]{
  return (data.items??[{...data.facts,servings:data.recipe.yieldCount}]).map(item=>({...item,meal,log_date:date,barcode:null}));
}

function panel(n:Record<string,unknown>|undefined,label:string):Facts{
  const calories=amount(n?.calories,"kcal"),protein=amount(n?.proteinContent,"g"),
    carbs=amount(n?.carbohydrateContent,"g"),fat=amount(n?.fatContent,"g");
  if(calories===null || protein===null || carbs===null || fat===null)
    throw Error(label+": Missing or unclear calories, protein, carbs or fat. Try the paste option below.");
  return {name:"Imported nutrition",serving:"1 serving",calories,protein,carbs,fat,
      sodium_mg:amount(n?.sodiumContent,"mg"),sugars:amount(n?.sugarContent,"g"),
      fiber:amount(n?.fiberContent,"g"),saturated_fat:amount(n?.saturatedFatContent,"g"),
      added_sugars:amount(n?.addedSugarContent,"g")};
}
