"use client";

import {quantity,displayQuantity,household,spoons} from "@/lib/foodQuantity";
import type {PortionState} from "./mealDraft";
import { useLayoutEffect, useRef, useState } from "react";
import { extraFacts, macros, portionMultiplier, servingBasis, type Facts } from "@/lib/nutrition";
import styles from "./nutrition.module.css";

const required = [{ key: "calories", label: "Calories" }, ...macros] as const;
const format = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export default function Portion({ facts, count, setCount, barcode, manual, restored, changed }: {
  restored?:PortionState;
  changed?:(state:PortionState)=>void;
  manual: boolean;
  facts: Partial<Facts>;
  count: string;
  setCount: (value: string) => void;
  barcode: string;
}) {
  const labelFields = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState(facts.serving ?? "");
  const [values, setValues] = useState(facts);
  const [name,setName]=useState(facts.name??"");
  const [editing, setEditing] = useState(restored?.editing ?? (!label || !facts.name || required.some(({key}) => facts[key] == null)));
  const basis = servingBasis(label);
  const [size, setSize] = useState(restored?.size ?? String(basis.size));
  const [customCup,setCustomCup]=useState(restored?.customCup??"");
  const measure=household(label)??(!manual && quantity(customCup)?{unit:"cup",amount:(basis.unit==="g"?basis.size:1)/quantity(customCup)}:null);
  const units:Record<string,number>={servings:1};
  if(!manual && measure){
    for(const u of Object.keys(spoons)) units[u]=spoons[u]/(measure.amount*spoons[measure.unit]);
  }
  if(!manual && ["g","ml"].includes(basis.unit)) units[basis.unit]=1/basis.size;
  const [selected,setSelected]=useState(restored?.unit??(!manual && measure?measure.unit:"servings"));
  const unit=Object.hasOwn(units,selected)?selected:"servings";
  const [raw,setRaw]=useState(()=>restored?.amount??displayQuantity(portionMultiplier(Number(size),quantity(count),basis.size)/units[unit]));
  const multiplier=quantity(raw)*units[unit];
  useLayoutEffect(()=>{
    changed?.({facts:{...values,name,serving:label},size,count,editing,unit,customCup,amount:raw});
  },[changed,values,name,label,size,count,editing,unit,raw,customCup]);
  function changeAmount(value:string,next=unit){
    setRaw(value);
    setCount(String(quantity(value)*units[next]));
  }

  function toggleFacts() {
    if (editing) {
      const invalid = labelFields.current?.querySelector<HTMLInputElement>("input:invalid");
      if (invalid) {
        const details = invalid.closest("details");
        if (details) details.open = true;
        invalid.reportValidity();
        return;
      }
    }
    setEditing(!editing);
  }

  function amount(value: number | null | undefined, unit: string) {
    return value == null || !multiplier ? "—" : format(value * multiplier) + unit;
  }

  function input(key: keyof Omit<Facts, "name" | "serving">, optional = false) {
    return <input name={key} className="input" type="number" min="0" step="any" inputMode="decimal"
      required={!optional} defaultValue={facts[key] ?? ""}
      onChange={e => setValues({ ...values, [key]: e.target.value === "" ? null : e.target.valueAsNumber })} />;
  }

  const labelInput = (
    <label className="field">{manual ? "Serving size" : "Label serving size"}
      <input className="input" name="serving" required placeholder="e.g. 1 egg" value={label}
        onChange={e => {
          setLabel(e.target.value);
          setSelected("servings");setRaw(count);setCustomCup("");
          setSize(String(servingBasis(e.target.value).size));
        }} />
    </label>
  );
  const nutrientInputs = <>
    <div className={styles.factGrid}>
      {required.map(({key, label}) => <label key={key} className="field">
        {label}{key !== "calories" && " (g)"}{input(key)}
      </label>)}
    </div>
    <details className={styles.details}>
      <summary>More nutrients</summary>
      <p className="small muted">Leave unknown values blank.</p>
      <div className={styles.factGrid}>
        {extraFacts.map(({ key, label, unit }) => (
          <label className="field" key={key}>{label} ({unit}){input(key, true)}</label>
        ))}
      </div>
    </details>
  </>;
  const singleServing = !manual && label === "1 serving";
  const complete = required.every(({key}) => values[key] != null);
  return <>
    <label className="field">Food name
      <input className="input" name="name" placeholder="e.g. Scrambled eggs" required value={name} onChange={e=>setName(e.target.value)} />
    </label>
    {manual && labelInput}
    <div className={styles.factGrid}>
      <label className="field">Amount
        <input className="input" type="text" required placeholder="e.g. 3/4" value={raw}
          onChange={e=>changeAmount(e.target.value)}/>
      </label>
      <label className="field">Unit
        <select className="input" value={unit} onChange={e=>{
          const next=e.target.value;
          setSelected(next);changeAmount(displayQuantity(multiplier/units[next]),next);
        }}>
          {Object.keys(units).map(u=><option key={u} value={u}>{u==="servings"?"Servings":u}</option>)}
        </select>
      </label>
    </div>
    {!manual && !household(label) && <details className={styles.details}>
      <summary>Set a cup conversion</summary>
      <label className="field">One cup equals how many {basis.unit==="g"?"grams":"label servings"}?
        <input className="input" type="text" placeholder="From the label or a kitchen scale"
          value={customCup} onChange={e=>{
            setCustomCup(e.target.value);setSelected("servings");setRaw(count);
          }}/>
      </label>
      <small>For this entry only. Select cup, tbsp or tsp above after entering the conversion.</small>
    </details>}
    {!multiplier && <small role="alert">Enter an amount like 3/4, 1 1/2 or 0.75.</small>}
    {/* Persist the equivalent label servings so portion edits never rewrite saved facts. */}
    <input type="hidden" name="servings" value={multiplier} />
    {manual && <>
      <h3 className={styles.factTitle}>Nutrition per serving</h3>
      {nutrientInputs}
    </>}
    {(!manual || (complete && multiplier !== 1)) && (
      <section className={styles.portion} aria-label="Nutrition for your portion">
        <div aria-live="polite">
          <div className={styles.row}>
            <span>Your portion{multiplier>0 && " · "+raw+" "+(unit==="servings" && multiplier===1?"serving":unit)}</span>
            <strong>{amount(values.calories, " cal")}</strong>
          </div>
          <dl className={styles.portionMacros}>
            {macros.map(({key, label}) => <div key={key}>
              <dt>{label}</dt><dd>{amount(values[key], " g")}</dd>
            </div>)}
          </dl>
        </div>
        <details className={styles.details}>
          <summary>Nutrition details</summary>
          <dl className="stack-tight">
            {extraFacts.map(({key, label, unit}) => <div className={styles.row} key={key}>
              <dt>{label}</dt><dd>{amount(values[key], " " + unit)}</dd>
            </div>)}
          </dl>
        </details>
      </section>
    )}
    {!manual && <>
      {label && !singleServing && <p className="muted small">Label serving · {label}</p>}
      <button type="button" className="btn" aria-expanded={editing} aria-controls="label-facts"
        onClick={toggleFacts}>
        {editing ? "Hide nutrition facts" : "Edit nutrition facts"}
      </button>
      <div ref={labelFields} id="label-facts" hidden={!editing}>
        <div className="stack-tight">
          <p className="muted small">Enter the amounts for one serving on the package. Changing the label serving resets your serving size.</p>
          {labelInput}
          {nutrientInputs}
          {barcode && <p className="small muted">Saving updates the label for barcode {barcode} on your account. Earlier entries stay unchanged.</p>}
        </div>
      </div>
    </>}
  </>;
}
