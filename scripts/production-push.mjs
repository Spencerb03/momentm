// Assemble the four migrations in order as one transaction. No credentials in the output.
import { readFileSync } from "node:fs";
const live = "ccsmcwzkebypdcyscupc";
const dev = "nnyjgksukpklobtmcqwt";
const parts = ["push", "workout-reminders", "habit-reminders", "notifications"].map(name => {
  const src = readFileSync(new URL(`../supabase/${name}-dev.sql`, import.meta.url), "utf8").trim();
  if (!/^begin;$/m.test(src) || !src.endsWith("commit;")) throw Error("Unexpected SQL transaction");
  return src.slice(src.indexOf("begin;")+6,-7).trim().replaceAll(dev,live)
    .replaceAll("Missing Dev","Missing production").replace("select momentm_push.tick();","");
});
const script = `-- MOMENTM production initial install only. Never run against Dev.
begin;
set local lock_timeout='5s';
do $$ begin
 if to_regnamespace('momentm_push') is not null or
    to_regclass('momentm_backup_47e3476.baseline') is null or
    (select count(*) from pg_tables where schemaname='momentm_backup_47e3476' and rowsecurity)<>22 or
    not exists(select from vault.decrypted_secrets where name='momentm_anon_gateway' and
      convert_from(decode(translate(split_part(decrypted_secret,'.',2),'-_','+/') ||
      repeat('=',(4-length(split_part(decrypted_secret,'.',2))%4)%4),'base64'),'UTF8')::jsonb
      @> '{"role":"anon","ref":"${live}"}'::jsonb)
 then raise exception 'Expected a fresh production project, verified backup and production anon gateway'; end if;
end $$;
${parts.join("\n\n")}
-- Abort before committing if the combined evaluator cannot be planned.
select count(*) as eligible from momentm_push.scheduled(now());
select momentm_push.tick();
commit;`;
if (script.includes(dev) || (script.match(/^commit;/gm) || []).length!==1 ||
    !script.includes(live+".supabase.co/functions/v1/momentm-push")) throw Error("Incorrect release target");
console.log(script);
