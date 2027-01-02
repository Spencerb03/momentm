import {useLayoutEffect,useRef,useReducer} from "react";
import {useDrafts} from "@/components/drafts/Drafts";
import type {Entry} from "@/lib/drafts";
import type {Facts,FoodInput,Meal,Recipe} from "@/lib/nutrition";
import type {CatalogFood} from "@/lib/foodCatalog";
import type {Product} from "@/lib/productSearch";

export type PortionState={customCup?:string;unit?:string;amount?:string;facts:Partial<Facts>;size:string;count:string;editing:boolean};
export type FoodState=PortionState & {code:string;matched:string;source:string;portion:string};
export type Selection={product?:Product;catalog?:CatalogFood;initial?:FoodInput;index?:number;scan?:boolean;state?:FoodState};
export type Matches={query:string;items:Product[];more:boolean;limit:number;menuLimit:number};
export type MealDraft={
  meal:Meal;date:string;items:FoodInput[];current:Selection|null;query:string;
  matches?:Matches;from:string;batch:string;
};
export const mealKey=(date:string,meal:Meal)=>"food:"+date+":"+meal;
export const mealUrl=(date:string,meal:Meal)=>"/nutrition?date="+date+"&draft="+meal;

export function useMealDraft(saved:Entry|undefined,fields:MealDraft,enabled:boolean) {
  return useNutritionDraft(saved,fields,enabled,mealKey(fields.date,fields.meal),"food",fields.meal,!!(fields.current || fields.items.length));
}

export type TemplateDraft=MealDraft & {
  swap?:number;recipe:Recipe|null;name:string;templateId?:string;view:"foods"|"draft";inIngredient:boolean;
};

export function useNutritionDraft(saved:Entry|undefined,fields:MealDraft | TemplateDraft,enabled:boolean,
  id:string,category:"recipe"|"meal"|"food",title:string,hasContent:boolean) {
  const {store,entries}=useDrafts();
  const row=entries.find(e=>e.id===id);
  const [{revision,error},acknowledge]=useReducer(
    (_:{revision:string|null;error:string},next:{revision:string|null;error:string})=>next,
    {revision:saved?.revision??null,error:""}
  );
  const done=useRef(false);

  const json=enabled && hasContent ? JSON.stringify(fields) : "";
  const last=useRef(saved?.content?JSON.stringify(saved.content.fields):"");
  const blocked=enabled && (!!row?.conflict || (row?.content?row.revision:null)!==revision);
  useLayoutEffect(()=>{
    if(!enabled || !store || done.current || blocked || last.current===json) return;
    const content=json?{category,title,updated:new Date().toISOString(),fields:JSON.parse(json)}:null;
    const ok=store.save(id,content,revision);
    if(ok){
      last.current=json;
      acknowledge({revision:content?store.entries.get(id)!.revision:null,error:""});
    }
    else acknowledge({revision,error:"Couldn’t save the draft. Keep this window open."});
  },[blocked,enabled,category,title,id,json,store,revision]);
  function check(){
    const live=store?.entries.get(id);
    if(!store || live?.conflict || (live?.content?live.revision:null)!==revision)
      throw Error("Draft changed elsewhere. Reopen it in Drafts.");
  }
  function clear(){
    check();
    if(revision && !store!.save(id,null,revision)) throw Error("Couldn’t clear the draft. Check your log before retrying.");
    done.current=true;
    void store!.sync();
  }
  return {clear,check,blocked,error:blocked?"This draft changed elsewhere. Reopen it from Drafts.":error,
    status:row?.content?(row.base===row.revision?"Draft saved":"Saved on device"):""};
}
