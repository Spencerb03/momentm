export const categories = [
  {id:"workouts", label:"Workouts", detail:"Before and at the start", sample:"Your run starts in 15 minutes.", short:"Run · 15 min", time:""},
  {id:"habits", label:"Habits", detail:"Individual and daily summary", sample:"You have 3 habits left today.", short:"3 habits left", time:"18:00"},
  {id:"review", label:"End-of-day review", detail:"When your review is unfinished", sample:"Your daily review is ready.", short:"Daily review", time:"21:00"},
  {id:"water", label:"Water", detail:"Pace and interval reminders", sample:"It’s time for a water break.", short:"Water break", time:"06:00"},
  {id:"meals", label:"Meal logging", detail:"Before an unlogged meal window ends", sample:"You haven’t logged lunch yet.", short:"Log lunch", time:""},
  {id:"challenge", label:"Challenge", detail:"Outstanding requirements", sample:"One challenge task remains today.", short:"1 task left", time:"19:00"},
  {id:"morning", label:"Morning overview", detail:"Your plan for the day", sample:"You have a run and 4 habits today.", short:"1 run · 4 habits", time:"07:00"},
  {id:"milestones", label:"Streaks & milestones", detail:"When you reach a milestone", sample:"You reached a 7-day streak.", short:"7-day streak", time:""},
  {id:"weekly", label:"Weekly progress", detail:"A recap of your week", sample:"Your weekly progress report is ready.", short:"Weekly recap", time:"18:00"},
  {id:"weight", label:"Weight logging", detail:"When you haven’t logged a weigh-in", sample:"Your weigh-in is still open today.", short:"Weigh-in", time:"07:00"},
] as const;
export type Category = typeof categories[number];
export const tones = ["Encouraging","Personalized & encouraging","Personalized","Straightforward","Minimal"] as const;
export type Tone = typeof tones[number];
export const modes = ["Every day","Weekdays & weekends","Custom by day"] as const;
export const days = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
export const badges = ["Unread notifications","Incomplete habits","Outstanding tasks","Off"] as const;
export const snoozes = [5,10,15,30,60];
export const leads = [120,90,60,45,30,15,10,5,0];
export const waterModes = ["Behind pace","At intervals","Both","Inactivity only"] as const;
export const habitModes = ["Individual and summary","Individual only","Summary only"] as const;

export type Rule = {
  enabled:boolean; tone:Tone | ""; mode:typeof modes[number];
  times:string[]; active:boolean[]; important:boolean;
};
export type Timing={leads:number[];late:number};
export function timing(raw:unknown):Timing|null {
 const t=raw as Partial<Timing>|null;
 if(!Array.isArray(t?.leads))return null;
 const selected=leads.filter(n=>t.leads?.includes(n));
 return {leads:selected,late:selected.length?pick(t.late,[0,15,30,60,90,120],0):0};
}
export const mealNames=["Breakfast","Lunch","Dinner","Snacks"] as const;
export const celebrationNames=["Habits","Workout streaks","Workout records","Nutrition","Water","Challenge"] as const;
export const draftLabels={
  journal:"Journal entries",food:"Food logs",checkin:"End-of-day reviews",workout:"Workout logs",plan:"Workout plans",
  recipe:"Recipes",meal:"Saved meals",habit:"Habits",challenge:"Challenges"
} as const;
export const draftKinds=Object.keys(draftLabels) as (keyof typeof draftLabels)[];
export const draftDelays=[0,5,15,30,60,120,240] as const;
type DraftChoice={enabled:boolean; delay:number};
export type Alerts = {
  draftTime:string; draftReminders:Record<keyof typeof draftLabels,DraftChoice>;
  expanded:boolean; waterEnd:string; waterGap:number; waterThreshold:number; mealEnabled:boolean[];
  challengeExtras:string[]; lastChance:string; lastImportant:boolean; dailyWin:boolean;
  celebrations:boolean[]; risk:string; riskImportant:boolean;
  habitExtras:string[];
  timerDelay:number; zone:string; late:number; overview:string; challengeWorkout:string;
  byActivity:Record<string,Timing|null>; eventTiming:Timing|null;
  setup:boolean; enabled:boolean; tone:Tone; snooze:number; badge:typeof badges[number];
  limit:number; group:number; rules:Record<Category["id"],Rule> & {drafts?:{enabled:boolean}};
  leads:number[]; water:typeof waterModes[number]; interval:number; habits:typeof habitModes[number]; mealLead:number;
};
function pick<T extends string|number>(value:unknown, options:readonly T[], fallback:T) {
  return options.includes(value as T) ? value as T : fallback;
}
export function cleanAlerts(raw:unknown): Alerts {
  const x=(raw??{}) as Partial<Alerts>;
  const rules={} as Alerts["rules"];
  for(const c of categories) {
    const saved=x.rules?.[c.id];
    const useWeekly=c.id==="weight"&&!x.expanded&&!saved?.enabled&&saved?.mode==="Every day"&&saved.times?.every(t=>t==="08:00");
    const r=useWeekly?undefined:saved;
    rules[c.id]={
      enabled:r?.enabled===true, tone:pick(r?.tone,["",...tones] as const,""),
      important:typeof r?.important==="boolean" ? r.important : c.id==="workouts",
      mode:pick(r?.mode,modes,c.id==="weekly"||c.id==="weight"?"Custom by day":"Every day"),
      times:days.map((_,i)=>{
        const t=r?.times?.[i];
        return typeof t==="string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : c.time;
      }),
      active:days.map((_,i)=>typeof r?.active?.[i]==="boolean"?r.active[i]:c.id==="weight"?i===0:c.id!=="weekly"||i===6),
    };
  }
  const draftReminders={} as Alerts["draftReminders"];
  for(const key of draftKinds){
    const saved=x.draftReminders?.[key];
    draftReminders[key]={enabled:saved?.enabled===true,delay:pick(saved?.delay,draftDelays,0)};
  }
  if(draftKinds.some(key=>draftReminders[key].enabled)) rules.drafts={enabled:true};
  const selected=leads.filter(n=>Array.isArray(x.leads)&&x.leads.includes(n));
  const clock=(t?:string)=>t&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)?t:"";
  const optional=(v?:string)=>v===""?"":clock(v)||"22:00";
  return {
    draftReminders,draftTime:clock(x.draftTime)||"21:00",
    expanded:x.expanded===true,waterEnd:clock(x.waterEnd)||"22:00",waterGap:pick(x.waterGap,[0,4,5],4),waterThreshold:pick(x.waterThreshold,[5,10,15,20,25,30],10),
    mealEnabled:mealNames.map((_,i)=>typeof x.mealEnabled?.[i]==="boolean"?x.mealEnabled[i]:i<3),
    challengeExtras:Array.isArray(x.challengeExtras)?Array.from(new Set(x.challengeExtras.filter(t=>clock(t)))):[],
    lastChance:optional(x.lastChance),lastImportant:x.lastImportant!==false,dailyWin:x.dailyWin!==false,
    celebrations:celebrationNames.map((_,i)=>x.celebrations?.[i]!==false),
    risk:x.risk===""?"":clock(x.risk)||"20:00",riskImportant:x.riskImportant!==false,
    habitExtras:Array.isArray(x.habitExtras)?Array.from(new Set(x.habitExtras.filter(t=>clock(t)))):[],zone:typeof x.zone==="string"?x.zone:"",late:pick(x.late,[0,15,30,60,90,120],0),
    timerDelay:pick(x.timerDelay,[0,5,30,60,90,120,180,240],120),
    overview:clock(x.overview),challengeWorkout:clock(x.challengeWorkout),
    byActivity:Object.fromEntries(["swim","walk","run","cycle","strength"].map(k=>[k,timing(x.byActivity?.[k])])),
    eventTiming:timing(x.eventTiming),setup:x.setup===true,enabled:x.enabled!==false,rules,
    tone:pick(x.tone,tones,"Encouraging"),badge:pick(x.badge,badges,badges[0]),
    snooze:pick(x.snooze,snoozes,15),limit:pick(x.limit,[0,3,5,8,10,15,20],8),
    group:pick(x.group,[0,5,10,15,30],10),leads:selected.length?selected:[60,15],
    water:pick(x.water,waterModes,"Behind pace"),interval:pick(x.interval,[1,2,3,4],2),
    habits:pick(x.habits,habitModes,habitModes[0]),mealLead:pick(x.mealLead,[5,10,15,30,60],15)};
}

export function previewText(c:Category,a:Alerts,name:string|null) {
  const tone=a.rules[c.id].tone||a.tone;
  const first=name?.trim().split(/\s+/)[0];
  const lead=Math.min(...a.leads);
  const sample=c.id==="workouts" ? lead ? `Your run starts in ${lead} minutes.` : "Your run starts now." : c.sample;
  if(tone==="Minimal") return c.id==="workouts" ? `Run · ${lead ? lead+" min":"now"}` : c.short;
  if(tone==="Straightforward") return sample;
  if(tone==="Personalized") return first ? `Hi ${first}! ${sample}` : sample;
  const praise=c.id==="milestones"?"Great work":"You’ve got this";
  return praise+(tone==="Personalized & encouraging" && first ? ", "+first : "")+"! "+sample;
}
