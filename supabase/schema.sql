-- Workout Tracker: database setup for Supabase.
-- Paste all of this into Supabase → SQL Editor → New query → Run. Safe to run again.

-- Every piece of a user's data is one row: a day, a routine, an exercise or their settings.
create table if not exists public.records (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('day', 'template', 'exercise', 'settings')),
  key        text not null,
  data       jsonb,
  deleted    boolean not null default false,
  edited_at  bigint,  -- when it was changed on the device (ms), to pick the newer edit if two devices clash
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, kind, key)
);

alter table public.records add column if not exists edited_at bigint;

create index if not exists records_user_updated on public.records (user_id, updated_at);

-- The server sets the time of every change (used to fetch only what changed).
create or replace function public.records_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists records_touch on public.records;
create trigger records_touch before insert or update on public.records
  for each row execute function public.records_touch();

-- Row Level Security: people can only ever read and change their own rows.
alter table public.records enable row level security;

drop policy if exists "Own records only" on public.records;
create policy "Own records only" on public.records
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.records from anon;
grant select, insert, update, delete on public.records to authenticated;

-- "Delete my account": removes the login and (via cascade) all of the user's data.
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
