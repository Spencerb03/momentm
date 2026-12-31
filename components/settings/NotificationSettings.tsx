"use client";

import {useEffect, useRef, useState, type ReactNode} from "react";
import {useProfile} from "../ProfileProvider";
import DeviceSettings from "./DeviceSettings";
import {getPreferences,savePreferences} from "@/lib/data/preferences";
import {applyPrefs} from "@/lib/prefsStore";
import {DEFAULT_PREFS} from "@/lib/preferences";
import {categories,tones,modes,days,leads,badges,snoozes,waterModes,habitModes,cleanAlerts,previewText,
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

type View = "home"|"devices"|"defaults"|"setup"|"tone"|"finish"|Category["id"];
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
      const prefs=await getPreferences()??DEFAULT_PREFS;
      const next=cleanAlerts({...a,setup:a.setup||wizard});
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
      {c.id==="workouts" && <div className="stack-tight"><strong>Remind me before a workout</strong>
        <div className={css.chips}>{leads.map(n=><button type="button" key={n} aria-pressed={a.leads.includes(n)}
          disabled={a.leads.length===1 && a.leads.includes(n)}
          onClick={()=>change({leads:leads.filter(l=>l===n?!a.leads.includes(l):a.leads.includes(l))})}>{n?n+" min":"At start"}</button>)}</div>
        <small>Choose one or more. Per-workout changes are coming with workout delivery.</small></div>}
      {c.id==="habits" && <Choice title="Reminder type" options={habitModes} value={a.habits} change={habits=>change({habits})}/>}
      {c.id==="water" && <>
        <Choice title="Water reminders" options={waterModes} value={a.water} change={water=>change({water})}/>
        {a.water!=="Behind pace" && <Choice title="Interval" options={[1,2,3,4]} value={a.interval} format={n=>n===1?"Hourly":"Every "+n+" hours"} change={interval=>change({interval})}/>}
      </>}
      {c.id==="meals" && <Choice title="Before each meal window ends" options={[5,10,15,30,60]} value={a.mealLead} format={n=>n+" minutes"} change={mealLead=>change({mealLead})}/>}
      <Schedule category={c} rule={r} edit={edit}/>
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
            {row("Allow reminders",a.enabled?count+" of 10 selected":"Paused · choices kept",<Toggle label="Allow reminders" checked={a.enabled} change={enabled=>change({enabled})}/>)}
            {link("Manage devices","Registration and test alerts","devices")}
          </div>
          <div className={css.intro}>
            <strong>{a.setup?"Reminder preferences":"Choose your reminders"}</strong>
            <p className="small">Your choices sync across your account. Scheduled alerts are coming soon. Device tests still work.</p>
            <button className="btn btn-primary" onClick={()=>{setBeforeSetup(draft);go("setup");}}>{a.setup?"Review setup":"Start setup"}</button>
          </div>
          <div className={css.group}>{link("Delivery & style",a.tone+" · "+a.snooze+" min snooze","defaults")}</div>
          <h2>Categories</h2>
          <p className="muted small">Tap a name to edit its schedule. Completed tasks will skip reminders.</p>
          {list}
        </> : wizard ? <>
          <small>Step {view==="setup"?1:view==="tone"?2:3} of 3</small>
          <h2>{view==="setup"?"Choose your categories":view==="tone"?"Pick a tone":"Set your limits"}</h2>
          {view==="setup"?list:view==="tone"?<>{tone}{preview}</>:<>{limits}<strong>{count} categories selected · {a.enabled?"Enabled":"Paused"}</strong>
            <p className="small">Your settings will be saved for upcoming reminders. No automatic alerts will start today.</p></>}
          <button className="btn btn-primary" onClick={()=>view==="finish"?save():go(view==="setup"?"tone":"finish")}>{view==="finish"?"Finish & save":"Continue"}</button>
        </> : view==="defaults" ? <>
          <h2>Delivery & style</h2>{tone}{preview}
          <Choice title="App icon badge" options={badges} value={a.badge} change={badge=>change({badge})}/>
          <Choice title="Default snooze" options={snoozes} value={a.snooze} format={n=>n+" minutes"} change={snooze=>change({snooze})}/>
          <small>Other snooze lengths will be available when you open a reminder.</small>{limits}
        </> : category && detail(category)}
      </fieldset>
      {!wizard && draft && <div className="card-actions save-bar">
        <button className="btn btn-primary" disabled={busy} onClick={()=>save()}>{busy?"Saving…":"Save changes"}</button>
        <button className="btn" disabled={busy} onClick={()=>{setDraft(undefined);setError("");}}>Discard</button>
      </div>}
      {saved && <p role="status">Saved to your account.</p>}
    </>}
    {error && <p role="alert">{error} {!stored && <button className="link-button" onClick={()=>{setError("");setRetry(n=>n+1);}}>Retry</button>}</p>}
  </div>;
}
