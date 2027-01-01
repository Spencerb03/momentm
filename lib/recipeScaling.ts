import type {FoodInput,Recipe} from "./nutrition";

// Keep the original quantities so toggling a link restores the unscaled amount.
export function scaleRecipe(items:FoodInput[],recipe:Recipe,index:number,change:FoodInput | boolean){
  const scaling=items.map((item,i)=>recipe.scaling?.[i]??{base:item.servings||1,linked:true});
  const next=items.slice();
  if(typeof change==="boolean") scaling[index]={...scaling[index],linked:change};
  else next[index]=change;
  if(!scaling.length) scaling.push({base:next[0].servings||1,linked:true});
  const ratio=next[0].servings/scaling[0].base;
  if(index>0 && typeof change!=="boolean"){
    const linked=scaling[index]?.linked??true;
    scaling[index]={linked,base:change.servings/(linked && ratio>0?ratio:1)};
  } else if(ratio>0){
    for(let i=1;i<next.length;i++){
      if(index!==0 && i!==index) continue;
      const {base,linked}=scaling[i];
      next[i]={...next[i],servings:Number((base*(linked?ratio:1)).toFixed(6))};
    }
  }
  return {items:next,recipe:{...recipe,scaling}};
}
