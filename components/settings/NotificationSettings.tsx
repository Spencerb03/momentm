"use client";
import {HealthDetails} from "./PushHealth";

import {useEffect, useRef, useState, type ReactNode} from "react";
import {useProfile} from "../ProfileProvider";
import DeviceSettings from "./DeviceSettings";
import {getPreferences,savePreferences} from "@/lib/data/preferences";
import {applyPrefs} from "@/lib/prefsStore";
import {DEFAULT_PREFS} from "@/lib/preferences";
import {draftKinds,draftLabels,draftDelays,mealNames,celebrationNames} from "@/lib/notifications";
import {TestReminders} from "./TestReminders";
import {ClockList} from "../habits/HabitReminderEditor";
import {WorkoutTiming} from "./WorkoutTiming";
import {ACTIVITIES} from "@/lib/workouts";
import {categories,tones,modes,days,badges,snoozes,waterModes,habitModes,cleanAlerts,previewText,
  type Category,type Alerts,type Rule} from "@/lib/notifications";
import css from "./notifications.module.css";

function Toggle({checked,label,change}:{checked:boolean;label:string;change:(v:boolean)=>void}) {
  return <button type="button" role="switch" aria-label={label} aria-checked={checked} className={css.toggle}
    onClick={()=>change(!checked)}><span/></button>;
}

function Choice<T extends string|number>({title,value,options,change,format=String}:{
  title:string;value:T;options:readonly T[];change:(v:T)=>void;format?:(v:T)=>string
}) {
  return <label className="field">{title}
    <select className="input" value={value} onChange={e=>change(options[e.target.selectedIndex])}>
      {options.map(o=><option value={o} key={o}>{format(o)}</option>)}
    </select>
  </label>;
}

function Schedule({category:c,rule:r,edit}:{category:Category;rule:Rule;edit:(patch:Partial<Rule>)=>void}) {
  const groups = r.mode===modes[0] ? ["Every day"] : r.mode===modes[1] ? ["Mon–Fri","Sat–Sun"] : days;
  function indices(i:number) {
    return days.map((_,j)=>j).filter(j=>groups.length===1 || (groups.length===2 ? Number(j>=5)===i : i===j));
  }
  return <>
    <Choice title="Schedule" value={r.mode} options={modes} change={mode=>edit({
      mode,active:days.map(()=>true),times:days.map((_,i)=>r.times[mode===modes[0]?0:mode===modes[1]?i<5?0:5:i]),
    })}/>
    {groups.map((label,i)=>{
      const ids=indices(i), first=ids[0], on=r.active[first];
      if(!c.time && groups.length===1) return null;
      return <div className={css.day} key={label}>
        {groups.length===1 ? <strong>{c.id==="water"?"Start time":"Time"}</strong> :
          <label><input type="checkbox" checked={on} disabled={on && !r.active.some((v,j)=>v && !ids.includes(j))} onChange={()=>edit({active:r.active.map((v,j)=>ids.includes(j)?!on:v)})}/> {label}</label>}
        {on && c.time && <input aria-label={label+" time"} className="input" type="time" required value={r.times[first]}
          onChange={e=>{if(e.target.value)edit({times:r.times.map((v,j)=>ids.includes(j)?e.target.value:v)});}}/>}
      </div>;
    })}
  </>;
}

type View = "drafts"|"home"|"devices"|"defaults"|"setup"|"tone"|"finish"|Category["id"];
export default function NotificationSettings({active,pushTest}:{active:boolean;pushTest:boolean}) {
  const {profile}=useProfile();
  const top=useRef<HTMLDivElement>(null);
  const [view,setView]=useState<View>("home");
  const [stored,setStored]=useState<Alerts>();
  const [draft,setDraft]=useState<Alerts>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState(false);
  const [retry,setRetry]=useState(0);
  const [beforeSetup,setBeforeSetup]=useState<Alerts>();
  useEffect(()=>{
    if(!active || draft)return;
    let alive=true;
    getPreferences().then(p=>{if(alive){setStored(cleanAlerts(p?.notifications));setError("");}})
      .catch(()=>{if(alive)setError("Couldn’t load your preferences. Check your connection.");});
    return ()=>{alive=false;};
  },[active,retry,draft]);

  const a=draft??stored??cleanAlerts(undefined);
  const wizard=view==="setup"||view==="tone"||view==="finish";
  const category=categories.find(c=>c.id===view);
  const example=category??categories[0];
  const draftCount=draftKinds.filter(k=>a.draftReminders[k].enabled).length;
  const count=categories.filter(c=>a.rules[c.id].enabled).length;
  function go(next:View) {
    setView(next);
    setSaved(false);
    requestAnimationFrame(()=>top.current?.scrollIntoView({block:"start"}));
  }
  function change(patch:Partial<Alerts>) {
    setDraft({...a,...patch});setError("");setSaved(false);
  }
  function rule(c:Category,patch:Partial<Rule>) {
    change({rules:{...a.rules,[c.id]:{...a.rules[c.id],...patch}}});
  }
  async function save() {
    setBusy(true);setError("");
    try {
      if(!a.draftTime){setError("Choose a daily draft summary time.");return;}
      if(a.rules.water.enabled&&a.water==="Inactivity only"&&!a.waterGap){setError("Select four or five hours for inactivity reminders.");return}
      if(a.rules.water.enabled&&a.rules.water.times.some((time,i)=>a.rules.water.active[i]&&time>=a.waterEnd)){
        setError("Water reminders need an end time later than the start time.");return;
      }
      const prefs=await getPreferences()??DEFAULT_PREFS;
      const next=cleanAlerts({...a,expanded:true,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,setup:a.setup||wizard});
      if(JSON.stringify(cleanAlerts(prefs.notifications))!==JSON.stringify(stored)) {
        setStored(cleanAlerts(prefs.notifications));
        setError("These settings changed on another device. Discard to load them, or save again to replace them.");
        return;
      }
      const merged={...prefs,notifications:next};
      await savePreferences(merged,true);
      applyPrefs(merged);
      setStored(next);setDraft(undefined);
      if(wizard)go("home");
      setSaved(true);
    } catch {setError("Couldn’t save to your account. Your changes are still here.");}
    finally {setBusy(false);}
  }
  function link(title:string,subtitle:string,screen:View) {
    return <button type="button" className={css.link} onClick={()=>go(screen)}>
      <span><strong>{title}</strong><small>{subtitle}</small></span><b aria-hidden>›</b>
    </button>;
  }
  function row(name:string,detail:string,toggle:ReactNode) {
    return <div className={css.row}><span><strong>{name}</strong><small>{detail}</small></span>{toggle}</div>;
  }
  const list=<div className={css.group}>{categories.map(c=>{
    const r=a.rules[c.id];
    return <div className={css.row} key={c.id}>
      {wizard ? <span><strong>{c.label}</strong><small>{c.detail}</small></span> :
        link(c.label,c.id==="workouts"?a.leads.map(n=>n?n+" min":"At start").join(" · "):c.detail,c.id)}
      <Toggle label={c.label} checked={r.enabled} change={enabled=>rule(c,{enabled})}/>
    </div>;
  })}</div>;
  const preview=<div className={css.preview}>
    <div><span className={css.icon}/> MOMENTM <small>Preview</small></div>
    <strong>{example.label}</strong><p>{previewText(example,a,profile.display_name)}</p>
  </div>;
  const tone=<Choice title="Default tone" value={a.tone} options={tones} change={tone=>change({tone})}/>;
  const limits=<>
    <Choice title="Daily limit" value={a.limit} options={[0,3,5,8,10,15,20]} change={limit=>change({limit})}
      format={n=>n?n+" notifications":"No limit"}/>
    <Choice title="Group nearby reminders" value={a.group} options={[0,5,10,15,30]} change={group=>change({group})}
      format={n=>n?"Within "+n+" minutes":"Off"}/>
    <p className="small muted">Grouped alerts count once. Important alerts stay separate and bypass the limit. Your iPhone Focus settings still apply.</p>
  </>;
  function detail(c:Category) {
    const r=a.rules[c.id],edit=(p:Partial<Rule>)=>rule(c,p);
    return <>
      {row(c.label,c.detail,<Toggle label={c.label} checked={r.enabled} change={enabled=>edit({enabled})}/>)}
      {c.id==="workouts" && <>
        <WorkoutTiming required value={{leads:a.leads,late:a.late}} change={v=>v&&change(v)}/>
        <label className="field">Unfinished workout reminder
          <select className="input" value={a.timerDelay} onChange={e=>change({timerDelay:Number(e.target.value)})}>
            {[0,5,30,60,90,120,180,240].map(m=><option key={m} value={m}>{!m?"Off":m===5?"5 minutes (test)":m+" minutes"}</option>)}
          </select>
        </label>
        <small>One alert while the timer is running. Planned workouts get at least 30 extra minutes beyond their planned duration.</small>
        <small>Only timed plans send advance reminders. Starting or logging stops those alerts. Saving uses {Intl.DateTimeFormat().resolvedOptions().timeZone}.</small>
        {(["overview","challengeWorkout"] as const).map(key=><div key={key} className={css.day}>
          <label><input type="checkbox" checked={!!a[key]} onChange={e=>change({[key]:e.target.checked?key==="overview"?"07:00":"19:00":""})}/> {key==="overview"?"Morning plan on workout days":"Unfinished challenge workout"}</label>
          {a[key]&&<input aria-label={key==="overview"?"Morning plan time":"Challenge reminder time"} className="input" type="time" value={a[key]} onChange={e=>e.target.value&&change({[key]:e.target.value})}/>}
        </div>)}
        <details><summary>Defaults by activity</summary>
        {ACTIVITIES.map(({key,label})=><div className="stack-tight" key={key}><strong>{label}</strong><WorkoutTiming value={a.byActivity[key]} change={v=>change({byActivity:{...a.byActivity,[key]:v}})}/></div>)}</details>
        <small>To test, plan a workout 7 minutes from now and choose a custom 5-minute reminder.</small>
      </>}
      {c.id==="habits" && <Choice title="Reminder type" options={habitModes} value={a.habits} change={habits=>change({habits})}/>}
      {c.id==="water" && <>
        <Choice title="Water reminders" options={waterModes} value={a.water} change={water=>change({water})}/>
        <label className="field">Stop water reminders<input type="time" className="input" value={a.waterEnd} onChange={e=>e.target.value&&change({waterEnd:e.target.value})}/></label>
        <Choice title="No water logged for" options={[0,4,5]} value={a.waterGap} format={n=>n?n+" hours":"Off"} change={waterGap=>change({waterGap})}/>
        {a.water!=="Inactivity only"&&a.water!=="At intervals"&&<Choice title="Behind by" options={[5,10,15,20,25,30]} value={a.waterThreshold} format={n=>n+"% of goal"} change={waterThreshold=>change({waterThreshold})}/>}
        <small>Uses the water habit linked in Nutrition. Inactivity starts at the scheduled start time or your last entry.</small>
        <Choice title="Minimum time between reminders" options={[1,2,3,4]} value={a.interval} format={n=>n===1?"Hourly":"Every "+n+" hours"} change={interval=>change({interval})}/>
      </>}
      {c.id==="meals"&&mealNames.map((label,i)=><div key={label}>{row(label,["11:30 AM","3:30 PM","10 PM","9 PM"][i]+" cutoff",<Toggle label={label} checked={a.mealEnabled[i]} change={v=>change({mealEnabled:a.mealEnabled.map((x,j)=>i===j?v:x)})}/>)}</div>)}
      {c.id==="challenge"&&<>
        <ClockList title="Extra check-ins while incomplete" values={a.challengeExtras} change={challengeExtras=>change({challengeExtras})}/>
        {row("Last chance","Only if incomplete",<Toggle label="Last chance" checked={!!a.lastChance} change={v=>change({lastChance:v?"22:00":""})}/>)}
        {a.lastChance&&<><input type="time" aria-label="Last chance time" className="input" value={a.lastChance} onChange={e=>e.target.value&&change({lastChance:e.target.value})}/>
        {row("Important last chance","Bypass the daily limit",<Toggle label="Important last chance" checked={a.lastImportant} change={lastImportant=>change({lastImportant})}/>)}</>}
        {row("Daily celebration","When requirements are complete",<Toggle label="Daily celebration" checked={a.dailyWin} change={dailyWin=>change({dailyWin})}/>)}
        <small>Choose milestone celebrations under Streaks &amp; milestones.</small>
      </>}
      {c.id==="milestones"&&<>
        {celebrationNames.map((name,i)=><div key={name}>{row(name,"",<Toggle label={name} checked={a.celebrations[i]} change={v=>change({celebrations:a.celebrations.map((x,j)=>i===j?v:x)})}/>)}</div>)}
        <small>First day once, then 7, 14, 30, 50, 75, 100, 150, 200, 250, 365, 500 and every 250 days after.</small>
        {row("Streak at risk","After seven days",<Toggle label="Streak at risk" checked={!!a.risk} change={v=>change({risk:v?"20:00":""})}/>)}
        {a.risk&&<><input type="time" aria-label="Risk reminder time" className="input" value={a.risk} onChange={e=>e.target.value&&change({risk:e.target.value})}/>
        {row("Important streak warnings","Bypass the daily limit",<Toggle label="Important streak warnings" checked={a.riskImportant} change={riskImportant=>change({riskImportant})}/>)}</>}
      </>}
      {c.id==="morning"&&<small>Includes planned workouts and replaces the separate workout overview on selected days.</small>}
      {c.id==="weight"&&<small>Your weight stays off the lock screen. Logging a weigh-in cancels the reminder.</small>}
      {c.id==="review"&&<small>One check-in only. Remaining calories and macros appear on Today.</small>}
      {c.id==="meals" && <Choice title="Before each meal window ends" options={[5,10,15,30,60]} value={a.mealLead} format={n=>n+" minutes"} change={mealLead=>change({mealLead})}/>}
      {c.id==="habits"&&<small>Open a habit in Habits to set individual times. Maximum-limit habits are excluded.</small>}
      {(c.id!=="habits"||a.habits!=="Individual only")&&<Schedule category={c} rule={r} edit={edit}/>}
      {c.id==="habits"&&a.habits!=="Individual only"&&<ClockList title="Additional summaries on selected days" values={a.habitExtras} change={habitExtras=>change({habitExtras})}/>}
      {row("Important","Bypass the limit and grouping",<Toggle label="Important" checked={r.important} change={important=>edit({important})}/>)}
      <Choice title="Notification tone" value={r.tone} options={["",...tones] as const} format={v=>v||"Default · "+a.tone} change={tone=>edit({tone})}/>
      {preview}
    </>;
  }
  return <div ref={top} id="setting-notifications" className={css.wrap}>
    {view!=="home" && <button className={css.back} onClick={()=>{
      if(view==="setup")setDraft(beforeSetup);
      go(view==="tone"?"setup":view==="finish"?"tone":"home");
    }}>‹ {view==="setup"?"Cancel":wizard?"Back":"Notifications"}</button>}
    {view==="devices" ? active && <DeviceSettings pushTest={pushTest}/> : !stored ?
      (!error && <p>Loading notification preferences…</p>) : <>
      <fieldset disabled={busy} className={css.content}>
        {view==="home" ? <>
          <div className={css.group}>
            {row("Allow reminders",a.enabled?count+" of 10 selected"+(draftCount?" · Draft reminders on":""):"Paused · choices kept",<Toggle label="Allow reminders" checked={a.enabled} change={enabled=>change({enabled})}/>)}
            {pushTest && <HealthDetails compact/>}
            {link("Manage devices","Registration and test alerts","devices")}
          </div>
          <div className={css.intro}>
            <strong>{a.setup?"Reminder preferences":"Choose your reminders"}</strong>
            <details><summary>Calendar event reminders</summary>
            <small>Separate from workouts. Follows Allow reminders.</small>
            <WorkoutTiming event inherit="No default reminder" value={a.eventTiming} change={eventTiming=>change({eventTiming})}/></details>
            <p className="small">Your choices sync across your account. Alerts follow your saved time zone. {a.expanded?"":"Save settings to activate the new schedules."}</p>
            <button className="btn btn-primary" onClick={()=>{setBeforeSetup(draft);go("setup");}}>{a.setup?"Review setup":"Start setup"}</button>
          </div>
            <TestReminders/>
          <div className={css.group}>{link("Delivery & style",a.tone+" · "+a.snooze+" min snooze","defaults")}</div>
          <div className={css.group}>{link("Draft reminders",draftCount?draftCount+" categories enabled":"Optional · active timers have separate settings","drafts")}</div>
          <h2>Categories</h2>
          <p className="muted small">Tap a name to edit its schedule. Completed tasks will skip reminders.</p>
          {list}
        </> : wizard ? <>
          <small>Step {view==="setup"?1:view==="tone"?2:3} of 3</small>
          <h2>{view==="setup"?"Choose your categories":view==="tone"?"Pick a tone":"Set your limits"}</h2>
          {view==="setup"?list:view==="tone"?<>{tone}{preview}</>:<>{limits}<strong>{count} categories selected · {a.enabled?"Enabled":"Paused"}</strong>
            <p className="small">Your settings will be saved for upcoming reminders. Enabled reminders will start on registered devices.</p></>}
          <button className="btn btn-primary" onClick={()=>view==="finish"?save():go(view==="setup"?"tone":"finish")}>{view==="finish"?"Finish & save":"Continue"}</button>
        </> : view==="drafts" ? <>
          <h2>Draft reminders</h2>
          <small>Choose one daily summary or a reminder after the last edit. Only synced, unfinished drafts count. Saving or discarding stops future alerts.</small>
          {!a.enabled && <strong>Reminders are paused. Turn on Allow reminders to receive alerts.</strong>}
          <label className="field">Daily summary time
            <input className="input" type="time" value={a.draftTime} onChange={e=>change({draftTime:e.target.value})}/>
          </label>
          <div className={css.group}>{link("Active workouts",!a.rules.workouts.enabled?"Workout reminders off":a.timerDelay?"After "+a.timerDelay+" minutes":"Off","workouts")}</div>
          <small>Running timers use the existing workout reminder. Workout logs below cover other unfinished entries.</small>
          <div className={css.group}>{draftKinds.map(key=>{
            const item=a.draftReminders[key];
            const update=(patch:Partial<typeof item>)=>change({draftReminders:{...a.draftReminders,[key]:{...item,...patch}}});
            return <div key={key}>
              {row(draftLabels[key],item.enabled?(item.delay?"After last edit":"Daily summary"):"Off",
                <Toggle label={draftLabels[key]} checked={item.enabled} change={enabled=>update({enabled})}/>)}
              {item.enabled && <div style={{padding:"0 15px 12px"}}>
                <Choice title={draftLabels[key]+" timing"} options={draftDelays} value={item.delay}
                  change={delay=>update({delay})} format={n=>n===0?"Daily summary":n===5?"5 minutes (test)":n+" minutes"}/>
              </div>}
            </div>;
          })}</div>
          <small>Draft alerts follow your account time zone and daily notification limit. Draft content stays private.</small>
        </> : view==="defaults" ? <>
          <h2>Delivery & style</h2>{tone}{preview}
          <Choice title="App icon badge" options={badges} value={a.badge} change={badge=>change({badge})}/>
          <Choice title="Default snooze" options={snoozes} value={a.snooze} format={n=>n+" minutes"} change={snooze=>change({snooze})}/>
          <small>Open a habit reminder to choose another snooze length.</small>{limits}
        </> : category && detail(category)}
      </fieldset>
      {!wizard && (draft || ((!a.expanded || !a.zone || a.zone!==Intl.DateTimeFormat().resolvedOptions().timeZone) && (view==="workouts"||view==="habits"||view==="home"))) && <div className="card-actions save-bar">
        <button className="btn btn-primary" disabled={busy} onClick={()=>save()}>{busy?"Saving…":draft?"Save changes":!a.expanded?"Activate saved schedules":"Use "+Intl.DateTimeFormat().resolvedOptions().timeZone}</button>
        {draft&&<button className="btn" disabled={busy} onClick={()=>{setDraft(undefined);setError("");}}>Discard</button>}
      </div>}
      {saved && <p role="status">Saved to your account.</p>}
    </>}
    {error && <p role="alert">{error} {!stored && <button className="link-button" onClick={()=>{setError("");setRetry(n=>n+1);}}>Retry</button>}</p>}
  </div>;
}
