import type { Content } from "./drafts";
import { MAX_JOURNAL, MOODS } from "./journal";
import { formatLongDate, formatTimestamp } from "./dates";

export type JournalFields = {
  body: string;
  mood: number | null;
  cursor?: number;
  original?: string | null;
};
export function journalFields(value: unknown): JournalFields | null {
  const f = value as JournalFields;
  if (!f || typeof f.body !== "string" || f.body.length > MAX_JOURNAL ||
      !(f.mood === null || (Number.isInteger(f.mood) && MOODS[f.mood-1]))) return null;
  return f;
}
export const legacyKey = (date:string) => "momentm.journalDraft." + date;
export function legacyDraft(date:string) {
  try { return journalFields(JSON.parse(localStorage.getItem(legacyKey(date)) || "null")); }
  catch { return null; }
}
export function words(body:string) {
  const count = body.match(/\S+/g)?.length ?? 0;
  return count + (count === 1 ? " word" : " words");
}
export const journalUrl = (date:string) => "/today?date=" + encodeURIComponent(date) + "#journal";
export function journalSummary(content:Content) {
  const f = journalFields(content.fields);
  return [f?.mood && MOODS[f.mood-1],words(f?.body ?? ""),"Edited " + formatTimestamp(content.updated)].filter(Boolean).join(" · ");
}
export function journalContent(date:string, fields:JournalFields): Content {
  return {category:"journal",title:formatLongDate(date),updated:new Date().toISOString(),fields};
}
