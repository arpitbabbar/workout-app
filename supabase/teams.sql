-- Workout Tracker: teams, weekly leaderboards and cheers.
-- Paste all of this into Supabase → SQL Editor → New query → Run (after schema.sql). Safe to run again.
--
-- What is shared: only daily TOTALS (active day yes/no, workouts, activities, kg lifted, minutes, steps),
-- plus your app name and emoji. Never the workouts themselves, notes or your email.
-- Totals are only sent by the app once you join a team or the Everyone board.
-- Nobody can read these tables directly: everything goes through the functions below,
-- which check who is allowed to see what.

/* ------------------------------ Tables ------------------------------ */

create table if not exists public.profiles (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  name        text not null default '' check (char_length(name) <= 30),
  emoji       text not null default '💪' check (char_length(emoji) <= 8),
  on_everyone boolean not null default false,   -- shown on the Everyone board (opt-in)
  updated_at  timestamptz not null default now()
);

create table if not exists public.daily_stats (
  user_id    uuid not null references auth.users (id) on delete cascade,
  day        date not null,                     -- the person's own local date
  active     boolean not null default false,    -- a workout, any activity, or 7,500+ steps
  workouts   smallint not null default 0,
  activities smallint not null default 0,
  kg         numeric not null default 0,
  minutes    integer not null default 0,
  steps      integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.teams (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 40),
  owner      uuid not null references auth.users (id) on delete cascade,
  code       text not null unique,              -- the invite code in the invite link
  created_at timestamptz not null default now()
);

create table if not exists public.team_members (
  team_id   uuid not null references public.teams (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default clock_timestamp(),
  primary key (team_id, user_id)
);
create index if not exists team_members_user on public.team_members (user_id);

create table if not exists public.cheers (
  from_user  uuid not null references auth.users (id) on delete cascade,
  to_user    uuid not null references auth.users (id) on delete cascade,
  day        date not null,
  created_at timestamptz not null default now(),
  primary key (from_user, to_user, day)
);
create index if not exists cheers_to on public.cheers (to_user, day);

-- Locked: no direct reading or writing from the app (no policies = no access)
alter table public.profiles     enable row level security;
alter table public.daily_stats  enable row level security;
alter table public.teams        enable row level security;
alter table public.team_members enable row level security;
alter table public.cheers       enable row level security;
revoke all on public.profiles, public.daily_stats, public.teams, public.team_members, public.cheers from anon, authenticated;

/* ----------------------------- Helpers ------------------------------ */

create or replace function public._me() returns uuid
language plpgsql stable set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Please sign in first'; end if;
  return u;
end $$;

create or replace function public._shares_team(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members x join public.team_members y on y.team_id = x.team_id
                 where x.user_id = a and y.user_id = b);
$$;

create or replace function public._both_on_everyone(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.profiles where user_id in (a, b) and on_everyone) = 2;
$$;

create or replace function public._clean_code(p text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

create or replace function public._new_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, 8);
$$;

-- When someone shares with nobody any more (no team, not on the Everyone board), their shared totals are deleted
create or replace function public._tidy(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.daily_stats s where s.user_id = p_user
    and not exists (select 1 from public.team_members m where m.user_id = p_user)
    and not exists (select 1 from public.profiles p where p.user_id = p_user and p.on_everyone);
$$;

-- Someone leaves a team. If they owned it, the longest-standing member takes over; the last one out deletes it.
create or replace function public._leave(p_team uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare next_owner uuid;
begin
  delete from public.team_members where team_id = p_team and user_id = p_user;
  if exists (select 1 from public.teams where id = p_team and owner = p_user) then
    select m.user_id into next_owner from public.team_members m where m.team_id = p_team order by m.joined_at limit 1;
    if next_owner is null then delete from public.teams where id = p_team;
    else update public.teams set owner = next_owner where id = p_team;
    end if;
  end if;
  perform public._tidy(p_user);
end $$;

/* --------------------------- Your own data --------------------------- */

create or replace function public.save_profile(p_name text, p_emoji text, p_everyone boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._me();
begin
  insert into public.profiles (user_id, name, emoji, on_everyone, updated_at)
  values (me, left(trim(coalesce(p_name, '')), 30), left(coalesce(nullif(trim(p_emoji), ''), '💪'), 8), coalesce(p_everyone, false), now())
  on conflict (user_id) do update
    set name = excluded.name, emoji = excluded.emoji, on_everyone = excluded.on_everyone, updated_at = now();
  perform public._tidy(me);
end $$;

-- The app sends the totals of days that changed: [{day, active, workouts, activities, kg, minutes, steps}, …]
create or replace function public.push_stats(p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._me();
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 400 then
    raise exception 'Send up to 400 days at a time';
  end if;
  insert into public.daily_stats (user_id, day, active, workouts, activities, kg, minutes, steps, updated_at)
  select distinct on (r.day) me, r.day, coalesce(r.active, false),
    least(greatest(coalesce(r.workouts, 0), 0), 10), least(greatest(coalesce(r.activities, 0), 0), 50),
    least(greatest(coalesce(r.kg, 0), 0), 999999), least(greatest(coalesce(r.minutes, 0), 0), 1440),
    least(greatest(coalesce(r.steps, 0), 0), 200000), now()
  from jsonb_to_recordset(p_rows) as r(day date, active boolean, workouts int, activities int, kg numeric, minutes int, steps int)
  where r.day between current_date - 400 and current_date + 1
  on conflict (user_id, day) do update
    set active = excluded.active, workouts = excluded.workouts, activities = excluded.activities,
        kg = excluded.kg, minutes = excluded.minutes, steps = excluded.steps, updated_at = now();
  perform public._tidy(me); -- not sharing with anyone: keep nothing
end $$;

/* ------------------------------- Teams ------------------------------- */

create or replace function public.create_team(p_name text) returns table (team_id uuid, invite_code text)
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._me(); t uuid; c text; n text := trim(coalesce(p_name, ''));
begin
  if char_length(n) not between 1 and 40 then raise exception 'Team name must be 1 to 40 characters'; end if;
  if (select count(*) from public.team_members m where m.user_id = me) >= 10 then
    raise exception 'You can be in up to 10 teams';
  end if;
  loop
    c := public._new_code();
    begin
      insert into public.teams (name, owner, code) values (n, me, c) returning id into t;
      exit;
    exception when unique_violation then -- that code is taken; try another
    end;
  end loop;
  insert into public.team_members (team_id, user_id) values (t, me);
  return query select t, c;
end $$;

-- What an invite link points to (works before signing in, shows only the team name and size)
create or replace function public.team_preview(p_code text) returns table (team_name text, members int, is_member boolean)
language sql stable security definer set search_path = '' as $$
  select t.name, (select count(*)::int from public.team_members m where m.team_id = t.id),
         exists (select 1 from public.team_members m where m.team_id = t.id and m.user_id = auth.uid())
  from public.teams t where t.code = public._clean_code(p_code);
$$;

create or replace function public.join_team(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._me(); t uuid;
begin
  select id into t from public.teams where code = public._clean_code(p_code);
  if t is null then raise exception 'That invite link or code doesn''t work any more. Ask for a new one.'; end if;
  if exists (select 1 from public.team_members where team_id = t and user_id = me) then return t; end if;
  if (select count(*) from public.team_members where user_id = me) >= 10 then raise exception 'You can be in up to 10 teams'; end if;
  if (select count(*) from public.team_members where team_id = t) >= 50 then raise exception 'This team is full (50 people)'; end if;
  insert into public.team_members (team_id, user_id) values (t, me);
  return t;
end $$;

create or replace function public.my_teams()
returns table (team_id uuid, team_name text, invite_code text, is_owner boolean, members int)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.code, t.owner = auth.uid(),
         (select count(*)::int from public.team_members x where x.team_id = t.id)
  from public.team_members m join public.teams t on t.id = m.team_id
  where m.user_id = auth.uid()
  order by m.joined_at;
$$;

create or replace function public.leave_team(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin perform public._leave(p_team, public._me()); end $$;

create or replace function public.remove_member(p_team uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._me();
begin
  if not exists (select 1 from public.teams where id = p_team and owner = me) then raise exception 'Only the team owner can remove people'; end if;
  if p_user = me then raise exception 'Use "Leave team" to leave'; end if;
  delete from public.team_members where team_id = p_team and user_id = p_user;
  perform public._tidy(p_user);
end $$;

create or replace function public.rename_team(p_team uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._me(); n text := trim(coalesce(p_name, ''));
begin
  if char_length(n) not between 1 and 40 then raise exception 'Team name must be 1 to 40 characters'; end if;
  update public.teams set name = n where id = p_team and owner = me;
  if not found then raise exception 'Only the team owner can rename the team'; end if;
end $$;

-- New invite code: the old link stops working (people already in the team stay)
create or replace function public.reset_invite(p_team uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._me(); c text;
begin
  if not exists (select 1 from public.teams where id = p_team and owner = me) then raise exception 'Only the team owner can do this'; end if;
  loop
    c := public._new_code();
    begin
      update public.teams set code = c where id = p_team;
      return c;
    exception when unique_violation then
    end;
  end loop;
end $$;

create or replace function public.delete_team(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._me(); gone uuid[];
begin
  select array_agg(user_id) into gone from public.team_members where team_id = p_team;
  delete from public.teams where id = p_team and owner = me;
  if not found then raise exception 'Only the team owner can delete the team'; end if;
  perform public._tidy(u) from unnest(gone) u;
end $$;

/* ---------------------------- Leaderboards --------------------------- */

-- One team's week: everyone's totals, ranked by active days. Empty if you're not in the team.
create or replace function public.team_board(p_team uuid, p_from date, p_to date, p_today date)
returns table (user_id uuid, name text, emoji text, is_me boolean, is_owner boolean, active_days int, active_dates date[],
               workouts int, activities int, kg numeric, minutes int, steps bigint, cheers int, cheered boolean)
language sql stable security definer set search_path = '' as $$
  select m.user_id, coalesce(p.name, ''), coalesce(p.emoji, '💪'), m.user_id = auth.uid(), m.user_id = t.owner,
    (count(*) filter (where s.active))::int,
    coalesce(array_agg(s.day order by s.day) filter (where s.active), '{}'),
    coalesce(sum(s.workouts), 0)::int, coalesce(sum(s.activities), 0)::int, coalesce(sum(s.kg), 0),
    coalesce(sum(s.minutes), 0)::int, coalesce(sum(s.steps), 0)::bigint,
    (select count(*)::int from public.cheers c where c.to_user = m.user_id and c.day between p_from and p_to),
    exists (select 1 from public.cheers c where c.from_user = auth.uid() and c.to_user = m.user_id and c.day = p_today)
  from public.team_members m
  join public.teams t on t.id = m.team_id
  left join public.profiles p on p.user_id = m.user_id
  left join public.daily_stats s on s.user_id = m.user_id and s.day between p_from and p_to
  where m.team_id = p_team and p_to - p_from between 0 and 62
    and exists (select 1 from public.team_members me where me.team_id = p_team and me.user_id = auth.uid())
  group by m.user_id, p.name, p.emoji, t.owner
  order by 6 desc, coalesce(sum(s.workouts), 0) + coalesce(sum(s.activities), 0) desc, coalesce(sum(s.minutes), 0) desc, 2;
$$;

-- Everyone who switched on the Everyone board (top 100, plus you)
create or replace function public.everyone_board(p_from date, p_to date, p_today date)
returns table (rank int, user_id uuid, name text, emoji text, is_me boolean, active_days int, active_dates date[],
               workouts int, activities int, kg numeric, minutes int, steps bigint, cheers int, cheered boolean)
language sql stable security definer set search_path = '' as $$
  with b as (
    select p.user_id, p.name, p.emoji, p.user_id = auth.uid() as is_me,
      (count(*) filter (where s.active))::int as active_days,
      coalesce(array_agg(s.day order by s.day) filter (where s.active), '{}') as active_dates,
      coalesce(sum(s.workouts), 0)::int as workouts, coalesce(sum(s.activities), 0)::int as activities,
      coalesce(sum(s.kg), 0) as kg, coalesce(sum(s.minutes), 0)::int as minutes, coalesce(sum(s.steps), 0)::bigint as steps
    from public.profiles p
    left join public.daily_stats s on s.user_id = p.user_id and s.day between p_from and p_to
    where p.on_everyone and auth.uid() is not null and p_to - p_from between 0 and 62
    group by p.user_id, p.name, p.emoji
  ), r as (
    select b.*, (rank() over (order by active_days desc, workouts + activities desc, minutes desc))::int as rnk
    from b where active_days > 0 or is_me
  )
  select r.rnk, r.user_id, r.name, r.emoji, r.is_me, r.active_days, r.active_dates, r.workouts, r.activities, r.kg, r.minutes, r.steps,
    (select count(*)::int from public.cheers c where c.to_user = r.user_id and c.day between p_from and p_to),
    exists (select 1 from public.cheers c where c.from_user = auth.uid() and c.to_user = r.user_id and c.day = p_today)
  from r where r.rnk <= 100 or r.is_me
  order by r.rnk, r.name
  limit 200;
$$;

-- Day-by-day totals of a teammate (or yourself), for their streak and recent weeks
create or replace function public.member_days(p_user uuid, p_from date, p_to date)
returns table (day date, active boolean, workouts int, activities int, kg numeric, minutes int, steps int)
language sql stable security definer set search_path = '' as $$
  select s.day, s.active, s.workouts::int, s.activities::int, s.kg, s.minutes, s.steps
  from public.daily_stats s
  where s.user_id = p_user and s.day between p_from and p_to and p_to - p_from <= 400
    and (p_user = auth.uid() or public._shares_team(auth.uid(), p_user))
  order by s.day;
$$;

/* ------------------------------- Cheers ------------------------------ */

create or replace function public.cheer(p_to uuid, p_day date) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._me();
begin
  if p_to = me then raise exception 'You can''t cheer yourself'; end if;
  if p_day not between current_date - 2 and current_date + 1 then raise exception 'You can only cheer recent days'; end if;
  if not (public._shares_team(me, p_to) or public._both_on_everyone(me, p_to)) then
    raise exception 'You can only cheer teammates and people on the Everyone board';
  end if;
  insert into public.cheers (from_user, to_user, day) values (me, p_to, p_day) on conflict do nothing;
end $$;

-- Who cheered you recently
create or replace function public.my_cheers(p_from date)
returns table (name text, emoji text, day date, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select coalesce(p.name, ''), coalesce(p.emoji, '💪'), c.day, c.created_at
  from public.cheers c left join public.profiles p on p.user_id = c.from_user
  where c.to_user = auth.uid() and c.day >= p_from
  order by c.created_at desc
  limit 50;
$$;

/* -------------------- Delete account (updated) ---------------------- */
-- Hands your teams over to the next member before removing the login and all your data.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t uuid;
begin
  if me is null then return; end if;
  for t in select id from public.teams where owner = me loop
    perform public._leave(t, me);
  end loop;
  delete from auth.users where id = me;
end $$;

/* ---------------------------- Permissions ---------------------------- */

revoke execute on function public._me(), public._shares_team(uuid, uuid), public._both_on_everyone(uuid, uuid),
  public._clean_code(text), public._new_code(), public._leave(uuid, uuid), public._tidy(uuid) from public, anon, authenticated;

revoke execute on function public.save_profile(text, text, boolean), public.push_stats(jsonb), public.create_team(text),
  public.team_preview(text), public.join_team(text), public.my_teams(), public.leave_team(uuid), public.remove_member(uuid, uuid),
  public.rename_team(uuid, text), public.reset_invite(uuid), public.delete_team(uuid), public.team_board(uuid, date, date, date),
  public.everyone_board(date, date, date), public.member_days(uuid, date, date), public.cheer(uuid, date), public.my_cheers(date),
  public.delete_my_account() from public, anon;

grant execute on function public.save_profile(text, text, boolean), public.push_stats(jsonb), public.create_team(text),
  public.team_preview(text), public.join_team(text), public.my_teams(), public.leave_team(uuid), public.remove_member(uuid, uuid),
  public.rename_team(uuid, text), public.reset_invite(uuid), public.delete_team(uuid), public.team_board(uuid, date, date, date),
  public.everyone_board(date, date, date), public.member_days(uuid, date, date), public.cheer(uuid, date), public.my_cheers(date),
  public.delete_my_account() to authenticated;

-- An invite link can show the team's name before you sign in
grant execute on function public.team_preview(text) to anon;
