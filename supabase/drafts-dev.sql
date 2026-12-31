-- MOMENTM preview: drafts only. No changes to completed entries.
begin;
create table if not exists public.entry_drafts (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (length(id) between 1 and 160),
  revision uuid not null,
  content jsonb check (content is null or jsonb_typeof(content) = 'object'),
  primary key (user_id, id)
);
alter table public.entry_drafts enable row level security;
revoke all on public.entry_drafts from anon, authenticated;
grant select, insert, update (revision, content) on public.entry_drafts to authenticated;
drop policy if exists own_drafts on public.entry_drafts;
create policy own_drafts on public.entry_drafts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
commit;
