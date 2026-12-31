"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import Card from "@/components/Card";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { useDrafts } from "@/components/drafts/Drafts";
import { draftId } from "@/lib/drafts";
import { deleteEntry, getEntry, journalError, saveEntry } from "@/lib/data/journal";
import { MAX_JOURNAL, MOODS, isEmptyEntry, promptFor } from "@/lib/journal";
import { journalContent, journalFields, legacyDraft, legacyKey, words, type JournalFields } from "@/lib/journalDraft";
import { addDays, formatLongDate, formatTimestamp, todayKey } from "@/lib/dates";
import type { JournalEntry } from "@/lib/types";
import styles from "./journal.module.css";

type Props = { date:string; resume:boolean; onResume:(day:string)=>void };

export default function JournalCard({date,resume,onResume}:Props) {
  const {store,entries,status} = useDrafts();
  const id = draftId("journal",date);
  const row = entries.find(e=>e.id===id);
  const draft = journalFields(row?.content?.fields);
  const revision = row?.content ? row.revision : null;
  const [entry,setEntry] = useState<JournalEntry | null>();
  const [loadError,setLoadError] = useState("");
  const [legacy,setLegacy] = useState(()=>legacyDraft(date));
  const [buffer,setBuffer] = useState<JournalFields | null>(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const [expanded,setExpanded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [own,setOwn] = useState<string | null>(null);
  const [dismissed,setDismissed] = useState<string | null>(null);
  const yesterday = addDays(date,-1);
  const previous = date===todayKey() && entries.find(e=>e.id===draftId("journal",yesterday) && e.content);
  const original = entry?.updated_at ?? null;
  const saved = {body:entry?.body ?? "",mood:entry?.mood ?? null};
  const current:JournalFields = buffer ?? draft ?? saved;
  const {body,mood} = current;
  const stale = draft && draft.original !== undefined && draft.original !== original;
  const loaded = entry!==undefined;
  const restored = draft && revision !== own && revision !== dismissed;
  const locked = busy || !!row?.conflict || !store || entry===undefined;
  const cursorKey = "momentm.cursor." + store?.user + "." + id;

  useEffect(()=>{
    let live = true;
    getEntry(date).then(e=>{if(live) setEntry(e);})
      .catch(err=>{if(live) setLoadError(journalError(err));});
    return ()=>{live=false;};
  },[date]);

  useEffect(()=>{
    if (!resume || !loaded) return;
    const frame = requestAnimationFrame(()=>document.getElementById("journal")?.scrollIntoView({block:"start"}));
    return ()=>cancelAnimationFrame(frame);
  },[resume,loaded]);

  useLayoutEffect(()=>{
    if (expanded) dialog.current?.showModal();
  },[expanded]);

  useLayoutEffect(()=>{
    const el = input.current;
    if (!el || !draft || (own===revision && document.activeElement===el)) return;
    let position = draft.cursor ?? body.length;
    try {
      const last = JSON.parse(localStorage.getItem(cursorKey) || "null");
      if (last?.revision===revision) position=last.position;
    } catch { /* Use the position saved with the text. */ }
    el.setSelectionRange(position,position);
  },[revision,expanded,entry,draft,body.length,cursorKey,own]);

  useEffect(()=>{
    const el = input.current;
    if (!revision || !el) return;
    function persistPosition() {
      if (!el || el.value!==body) return;
      try { localStorage.setItem(cursorKey,JSON.stringify({revision,position:el.selectionStart})); } catch {}
    }
    window.addEventListener("pagehide",persistPosition);
    document.addEventListener("visibilitychange",persistPosition);
    return ()=>{
      window.removeEventListener("pagehide",persistPosition);
      document.removeEventListener("visibilitychange",persistPosition);
    };
  },[revision,body,loaded,expanded,cursorKey]);

  function rememberCursor() {
    const el=input.current;
    if (!revision || !el) return;
    try { localStorage.setItem(cursorKey,JSON.stringify({revision,position:el.selectionStart})); } catch {}
  }

  function change(next:JournalFields) {
    if (!store || locked) return false;
    const unchanged = next.body===saved.body && next.mood===saved.mood;
    const fields = {...next,original:draft ? draft.original : original};
    if (!store.save(id,unchanged ? null : journalContent(date,fields),revision)) {
      setBuffer(fields);
      setError("Draft could not be saved. Keep this page open and copy your text before leaving.");
      return false;
    }
    setOwn(store.entries.get(id)?.revision ?? null);
    setBuffer(null);
    setError("");
    setMessage("");
    return true;
  }
  function discard() {
    if (change(saved)) setMessage("Draft discarded");
  }
  function importOld() {
    if (!legacy || revision || !change(legacy)) return;
    localStorage.removeItem(legacyKey(date));
    setLegacy(null);
    setMessage("Older draft imported");
  }
  async function submit(remove=false) {
    if (locked || !store || buffer) return;
    const latest = store.entries.get(id);
    if (latest?.conflict || (latest?.content ? latest.revision : null) !== revision) {
      setError("The draft changed. Review it before saving.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (remove && entry) {
        await deleteEntry(entry);
        setEntry(null);
        setMessage("Entry deleted");
      } else {
        if (!draft || isEmptyEntry(body,mood)) return;
        const result = await saveEntry(date,body.trim(),mood,entry ?? null);
        setEntry(result);
        if (!store.save(id,null,revision)) {
          setError("Entry saved. A draft remains. Review it in Drafts.");
          return;
        }
        void store.sync();
        setMessage("Entry saved");
      }
      setExpanded(false);
    } catch (err) { setError(journalError(err as Error)); }
    finally { setBusy(false); }
  }

  const editor = <div className={styles.editor}>
    <div className={styles.bar}>
      <strong>{formatLongDate(date)}</strong>
      <button className="btn btn-small" onClick={()=>setExpanded(!expanded)}>
        {expanded ? "Collapse" : "Expand"}
      </button>
    </div>
    {legacy && <div className={styles.notice}>
      Older draft on this device. Only import it if you wrote it.{" "}
      {revision ? "Finish the current draft first." :
        <button className="link-button" disabled={locked} onClick={importOld}>Import draft</button>}
      {" "}<button className="link-button" onClick={()=>setLegacy(null)}>Not now</button>
    </div>}
    {row?.conflict ? <Link href="/drafts">Two versions saved. Review them in Drafts.</Link> :
      restored && <div className={styles.notice} role="status">Draft restored ·{" "}
        <button className="link-button" onClick={()=>setDismissed(revision)}>Dismiss</button>
      </div>}
    {stale && <details className={styles.notice}>
      <summary>The saved entry changed elsewhere. Review before replacing it.</summary>
      <p className={styles.text}>{entry ? [entry.mood && MOODS[entry.mood-1],entry.body].filter(Boolean).join(" · ") : "Entry removed"}</p>
    </details>}
    <div className="field">
      <span>Mood (optional)</span>
      <div className="mood-picker" role="group" aria-label="Mood">
        {MOODS.map((label,i)=>{
          const on=mood===i+1;
          return <button key={label} disabled={locked} className={"btn btn-small"+(on?" selected":"")}
            aria-pressed={on} onClick={()=>change({...current,mood:on?null:i+1})}>{label}</button>;
        })}
      </div>
    </div>
    <textarea ref={input} aria-label="Journal entry" className="input journal-text" rows={5}
      readOnly={locked} maxLength={MAX_JOURNAL} placeholder={promptFor(date)} value={body}
      onBlur={rememberCursor}
      onChange={e=>change({body:e.target.value,mood,cursor:e.target.selectionStart})}/>
    <div className={styles.bar+" small muted"}>
      <span>{words(body)}{body.length>MAX_JOURNAL-500 && " · "+body.length+"/"+MAX_JOURNAL}</span>
      {row?.content && !buffer && <span>{row.base===revision ? "Draft saved" : "Saved on device"} · {formatTimestamp(row.content.updated)}</span>}
      {!draft && entry && <span>Last saved · {formatTimestamp(entry.updated_at)}</span>}
    </div>
    {error && <p className="form-message" role="alert">{error}</p>}
    {message && <span className="small muted" role="status">{message}</span>}
    {draft && status!=="Account connected" && <span className="small muted">{status}</span>}
    <div className="card-actions">
      {buffer && <button className="btn" onClick={()=>change(buffer)}>Retry draft</button>}
      {draft && !buffer && !row?.conflict && <>
        {stale ? <ConfirmButton label="Save entry" disabled={locked || isEmptyEntry(body,mood)}
          question="Replace the saved version with this draft?" onConfirm={()=>submit()}/> :
          <button className="btn btn-primary" disabled={locked || isEmptyEntry(body,mood)} onClick={()=>submit()}>
            {busy ? "Saving…" : "Save entry"}
          </button>}
        <ConfirmButton label="Discard draft" question="Discard these unsaved changes?" disabled={locked}
          confirmLabel="Discard" onConfirm={discard} small/>
      </>}
      {entry && !draft && !buffer && <ConfirmButton label="Delete entry" disabled={locked} danger small
        question="Permanently delete this entry?" confirmLabel="Delete" onConfirm={()=>submit(true)}/>}
    </div>
  </div>;

  return <div id="journal" className={styles.anchor}>
    <Card title="Journal">
      {previous && <button className="link-button small" onClick={()=>onResume(yesterday)}>Resume yesterday’s unfinished journal →</button>}
      {entry===undefined ? <p className="small muted">{loadError || "Loading…"}</p> :
        expanded ? <dialog aria-label="Full-screen journal" ref={dialog} className={styles.full} onCancel={()=>setExpanded(false)}>{editor}</dialog> : editor}
    </Card>
  </div>;
}
