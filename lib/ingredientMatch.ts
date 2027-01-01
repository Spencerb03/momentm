import {catalogFacts,indexCatalog,searchCatalog,type CatalogFood} from "./foodCatalog";

export type Index=ReturnType<typeof indexCatalog>;
const fractions:Record<string,string>={"½":"1/2","¼":"1/4","¾":"3/4","⅓":"1/3","⅔":"2/3","⅛":"1/8","⅜":"3/8","⅝":"5/8","⅞":"7/8"};
const weights:Record<string,number>={g:1,kg:1000,lb:453.592,oz:28.3495};
const volume:Record<string,number>={cup:48,tbsp:3,tsp:1,"fl oz":6,ml:1/4.929};
const aliases:Record<string,string>={pound:"lb",ounce:"oz",gram:"g",kilogram:"kg",tablespoon:"tbsp",teaspoon:"tsp",milliliter:"ml"};

export function ingredientLine(line:string){
  const clean=line.replace(/^[\s*•–-]+/,"").replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/g,c=>" "+fractions[c]).trim()
    .replace(/⁄/g,"/").replace(/(\d)-(\d+\/\d+)/g,"$1 $2");
  const start=clean.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)|^\d*\.?\d+/);
  const quantity=start?.[3]?Number(start[1]||0)+Number(start[2])/Number(start[3]):Number(start?.[0]||1);
  const rest=clean.slice(start?.[0].length??0).trim();
  const unitText=rest.match(/^(fl oz|lbs?|pounds?|oz|ounces?|kg|kilograms?|g|grams?|ml|milliliters?|cups?|tablespoons?|tbsp|teaspoons?|tsp|cloves?|pieces?|slices?)\b\.?/i)?.[0]??"";
  const singular=unitText.toLowerCase().replace(/\.$/,"").replace(/s$/,"");
  const unit=aliases[singular]??(singular||"piece");
  const name=rest.slice(unitText.length).trim().split(/,|\s+or\s+/i)[0].trim();
  let query=name.toLowerCase().replace(/\([^)]*\)/g," ").replace(/\b(large|small|medium|finely|thinly|chopped|minced|sliced|freshly|boneless|skinless|extra virgin|dry|divided|kosher|to taste)\b/g," ").trim();
  if(/chicken (cutlet|breast)/.test(query) && !/cooked/.test(query)) query="chicken breast skinless raw";
  if(/sun.dried tomato/.test(query)) query=/oil/i.test(rest)?"tomatoes sun dried oil":"tomatoes sun dried";
  if(/heavy (whipping )?cream/.test(query)) query="cream fluid heavy";
  if(/^(ground )?(black )?pepper$/.test(query)) query="pepper black";
  if(query==="olive oil") query="oil olive salad";
  if(query==="cooked rice" || query==="cooked white rice") query="white rice";
  if(query==="salt") query="salt table";
  return {line,name,query,quantity,unit,measured:!!start};
}

export function unitWeight(row:CatalogFood,unit:string){
  if(weights[unit]) return weights[unit];
  const candidates=row[3].flatMap(([label,g])=>{
    const match=label.match(/^([\d.]+) (fl oz|cup|tbsp|tsp|clove|piece|slice|large|medium|small)\b/i);
    if(!match || !Number(match[1])) return [];
    const u=match[2].toLowerCase();
    const factor=u===unit?1:volume[u] && volume[unit]?volume[unit]/volume[u]:unit==="piece" && /^(medium|large|small)$/.test(u)?1:0;
    if(!factor) return [];
    return [{weight:g*factor/Number(match[1]),rank:(u===unit?0:1)+(/, whipped|whole leaves/i.test(label)?2:0)}];
  });
  return candidates.sort((a,b)=>a.rank-b.rank)[0]?.weight;
}

export function suggest(index:Index,input:ReturnType<typeof ingredientLine>,query=input.query,choice=0){
  const options=searchCatalog(index,query).slice(0,20);
  const grams=options[choice] && input.measured?unitWeight(options[choice],input.unit):undefined;
  return {...input,query,options,choice,weight:grams?String(Number((grams*input.quantity).toFixed(3))):"",skip:false};
}

export function matchedFood(match:ReturnType<typeof suggest>){
  const row=match.options[match.choice];
  const grams=Number(match.weight)/match.quantity;
  if(!row || !(grams>0 && Number.isFinite(grams)) || !(match.quantity>=0.001)) return null;
  const facts=catalogFacts([row[0],row[1],row[2],[["1 "+match.unit,grams*match.quantity]]]);
  for(const key of ["calories","protein","carbs","fat","sodium_mg","sugars","fiber","saturated_fat"] as const){
    const batch=facts[key];
    if(batch!=null) facts[key]=batch/match.quantity;
  }
  return {...facts,name:match.name||row[1],servings:match.quantity,serving:"1 "+match.unit};
}
