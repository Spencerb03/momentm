const fractions:Record<string,string>={"½":"1/2","¼":"1/4","¾":"3/4","⅓":"1/3","⅔":"2/3","⅛":"1/8","⅜":"3/8","⅝":"5/8","⅞":"7/8"};
export function quantity(raw:string){
  const text=raw.replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/g,c=>" "+fractions[c]).trim().replace(/⁄/g,"/").replace(",",".");
  const f=text.match(/^(?:(\d+)[ -]+)?(\d+)\s*\/\s*(\d+)$/);
  const n=f?Number(f[1]||0)+Number(f[2])/Number(f[3]):/^\d*\.?\d+$/.test(text)?Number(text):0;
  return Number.isFinite(n) && n>0?n:0;
}
export function household(label:string){
  const match=label.trim().match(/^([\d\s⁄/.,½¼¾⅓⅔⅛⅜⅝⅞]+)\s*(cups?|tbsp|tsp|tablespoons?|teaspoons?)\b/i);
  if(!match || !quantity(match[1]))return null;
  const unit=match[2].toLowerCase();
  return {unit:unit.startsWith("cup")?"cup":unit.startsWith("tb")||unit.startsWith("table")?"tbsp":"tsp",amount:quantity(match[1])};
}
export const spoons:Record<string,number>={cup:48,tbsp:3,tsp:1};
export function displayQuantity(n:number){
  const whole=Math.floor(n);
  for(const d of [2,3,4,8]){
    const a=Math.round((n-whole)*d);
    if(a>0 && a<d && Math.abs(n-whole-a/d)<0.000001) return (whole?whole+" ":"")+a+"/"+d;
  }
  return String(Number(n.toFixed(6)));
}

export function equivalentServings(oldLabel:string,amount:number,newLabel:string){
  const mass=(label:string)=>{
    const grams=label.match(/\(([\d.]+)\s*g\)/i);
    if(grams) return Number(grams[1]);
    const m=label.match(/^([\d.]+)\s*(kg|g|grams?|lb|lbs|pounds?|oz|ounces?)\b/i);
    if(!m) return 0;
    return Number(m[1])*(/^kg$/i.test(m[2])?1000:/^g/i.test(m[2])?1:/^(lb|pound)/i.test(m[2])?453.592:28.3495);
  };
  const a=household(oldLabel),b=household(newLabel);
  if(a && b) return amount*a.amount*spoons[a.unit]/(b.amount*spoons[b.unit]);
  const old=mass(oldLabel),next=mass(newLabel);
  return old && next?amount*old/next:oldLabel===newLabel?amount:1;
}
