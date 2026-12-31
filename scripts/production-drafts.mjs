// Production upgrade only. Generate a single guarded SQL transaction.
import {readFileSync} from "node:fs";
function migration(name){
  const sql=readFileSync(new URL("../supabase/"+name+"-dev.sql",import.meta.url),"utf8").trim();
  if(!/^begin;$/m.test(sql)||!sql.endsWith("commit;")) throw Error("Unexpected transaction");
  return sql.slice(sql.indexOf("begin;")+6,-7);
}
console.log(`begin;
set local lock_timeout='5s';
${migration("drafts")}
${migration("active-workout").replaceAll("nnyjgksukpklobtmcqwt","ccsmcwzkebypdcyscupc").replace("momentm-dev","production")}
commit;`);
