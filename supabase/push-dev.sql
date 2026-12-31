-- MOMENTM Dev only. Apply once in the Dev SQL editor after deploying momentm-push.
-- First store the Dev public anon JWT as momentm_anon_gateway in Vault.
-- Keep the Edge gateway's JWT check on. Never use a service key here.
begin;
do $$ begin
  if not exists (select from vault.secrets where name='momentm_anon_gateway') then
    raise exception 'Missing Dev gateway credential';
  end if;
end $$;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create schema momentm_push;
revoke all on schema momentm_push from public, anon, authenticated;

create table momentm_push.devices (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users on delete cascade,
  endpoint text unique not null check (length(endpoint)<=2048 and endpoint ~ '^https://web[.]push[.]apple[.]com/[A-Za-z0-9_./~%+=-]+$'),
  keys jsonb not null check (coalesce(keys->>'auth','') ~ '^[a-zA-Z0-9_-]{22}$' and coalesce(keys->>'p256dh','') ~ '^[a-zA-Z0-9_-]{87}$'),
  label text not null check (length(label) between 1 and 40),
  enrolled timestamptz not null default now()
);
create index on momentm_push.devices(owner);
create table momentm_push.jobs (
  id uuid primary key default gen_random_uuid(),
  device uuid not null references momentm_push.devices on delete cascade,
  occurrence uuid not null,
  due timestamptz not null,
  status text not null default 'queued' check(status in ('queued','sending','accepted','failed','expired')),
  unique(device,occurrence)
);
create index on momentm_push.jobs(due) where status='queued';
create table momentm_push.sender (
  singleton boolean primary key default true check(singleton),
  public_key text,
  ticket uuid,
  requested timestamptz,
  last_run timestamptz
);
insert into momentm_push.sender default values;
alter table momentm_push.devices enable row level security;
alter table momentm_push.jobs enable row level security;
alter table momentm_push.sender enable row level security;
revoke all on all tables in schema momentm_push from public,anon,authenticated;

-- Account access is only through this function. Never return endpoint keys.
create function public.momentm_devices(cmd text, args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid := auth.uid();
  d uuid;
  pk text;
begin
  if u is null then raise exception 'Sign in required'; end if;
  select public_key into pk from momentm_push.sender;
  if cmd='register' then
    if pk is null or pk is distinct from args->>'publicKey' or octet_length(args::text)>4096 then
      raise exception 'Invalid registration';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(u::text,0));
    if (select count(*) from momentm_push.devices where owner=u)>=10
      and not exists(select from momentm_push.devices where owner=u and endpoint=args->>'endpoint')
      then raise exception 'Device limit'; end if;
    insert into momentm_push.devices as existing(owner,endpoint,keys,label)
    values(u,args->>'endpoint',args->'keys',args->>'label')
    on conflict(endpoint) do update set label=excluded.label, keys=excluded.keys
      where existing.owner=u returning id into d;
    if d is null then raise exception 'Already registered'; end if;
  elsif cmd='remove' then
    delete from momentm_push.devices where owner=u and id=(args->>'id')::uuid;
  elsif cmd='test' then
    select id into d from momentm_push.devices where owner=u and id=(args->>'id')::uuid for update;
    if d is null then raise exception 'Device missing'; end if;
    if not exists(select from momentm_push.jobs where device=d and occurrence=(args->>'occurrence')::uuid) then
      if exists(select from momentm_push.jobs where device=d and due>now()-interval '30 seconds') then
        return jsonb_build_object('limited',true);
      end if;
      insert into momentm_push.jobs(device,occurrence,due)
      values(d,(args->>'occurrence')::uuid,now()+interval '30 seconds');
    end if;
  elsif cmd<>'list' then raise exception 'Unknown request';
  end if;
  return jsonb_build_object('publicKey',pk,'registered',d,'devices',coalesce((
    select jsonb_agg(jsonb_build_object('id',x.id,'label',x.label,'enrolled',x.enrolled,
      'status',(select j.status from momentm_push.jobs j where j.device=x.id order by j.due desc limit 1))
      order by x.enrolled desc) from momentm_push.devices x where x.owner=u),'[]'::jsonb));
end $$;
revoke all on function public.momentm_devices(text,jsonb) from public,anon;
grant execute on function public.momentm_devices(text,jsonb) to authenticated;

-- Only a service-role call with a fresh, single-use ticket can claim a batch.
create function public.momentm_claim(nonce uuid, candidate jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare identity_pair jsonb; batch jsonb;
begin
  update momentm_push.sender set ticket=null,last_run=now()
    where ticket=nonce and requested>now()-interval '45 seconds';
  if not found then return null; end if;
  select decrypted_secret::jsonb into identity_pair from vault.decrypted_secrets where name='momentm_vapid_v1';
  if identity_pair is null then
    if exists(select from momentm_push.sender where public_key is not null) then raise exception 'Missing signing identity'; end if;
    perform vault.create_secret(candidate::text,'momentm_vapid_v1');
    identity_pair:=candidate;
    update momentm_push.sender set public_key=identity_pair->>'publicKey' where singleton;
  end if;
  with due as (
    select id from momentm_push.jobs where status='queued' and due<=now()
      and due>now()-interval '2 minutes' order by due limit 20 for update skip locked
  ), claimed as (
    update momentm_push.jobs j set status='sending' from due where j.id=due.id returning j.id,j.device
  )
  select jsonb_agg(jsonb_build_object('id',c.id,'endpoint',d.endpoint,'keys',d.keys))
    into batch from claimed c join momentm_push.devices d on d.id=c.device;
  return jsonb_build_object('identity',identity_pair,'jobs',coalesce(batch,'[]'::jsonb));
end $$;
create function public.momentm_finish(job uuid, code int)
returns void language plpgsql security definer set search_path='' as $$
declare d uuid;
begin
  update momentm_push.jobs set status=case when code between 200 and 299 then 'accepted' else 'failed' end
    where id=job and status='sending' returning device into d;
  if code in (404,410) then delete from momentm_push.devices where id=d; end if;
end $$;
revoke all on function public.momentm_claim(uuid,jsonb),public.momentm_finish(uuid,int) from public,anon,authenticated;
grant execute on function public.momentm_claim(uuid,jsonb),public.momentm_finish(uuid,int) to service_role;

create function momentm_push.tick() returns void language plpgsql set search_path='' as $$
declare token uuid;
begin
  update momentm_push.jobs set status='expired' where due<now()-interval '2 minutes' and status in ('queued','sending');
  update momentm_push.sender set ticket=gen_random_uuid(),requested=now()
    where (public_key is null or exists(select from momentm_push.jobs where status='queued' and due<=now()))
      and (ticket is null or requested<now()-interval '45 seconds') returning ticket into token;
  if token is not null then
    perform net.http_post(url:='https://nnyjgksukpklobtmcqwt.supabase.co/functions/v1/momentm-push',
      headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='momentm_anon_gateway')),
      body:=jsonb_build_object('ticket',token),timeout_milliseconds:=30000);
  end if;
end $$;
revoke all on function momentm_push.tick() from public,anon,authenticated;
select cron.schedule('momentm-push','10 seconds','select momentm_push.tick()');
select cron.schedule('momentm-push-cleanup','19 4 * * *',$cleanup$
  delete from momentm_push.jobs where due < now()-interval '7 days';
  delete from cron.job_run_details where jobid in (select jobid from cron.job where jobname='momentm-push')
    and end_time<now()-interval '1 day';
$cleanup$);
select momentm_push.tick();
commit;
