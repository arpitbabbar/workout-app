-- Workout Tracker: admin dashboard (admin.html).
-- Paste all of this into Supabase → SQL Editor → New query → Run. Safe to run again.
-- Then make yourself an admin with the one line that admin.html shows you after you sign in.

-- Who may open the admin dashboard. Locked: nobody can read or change it through the app.
create table if not exists public.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from public, anon, authenticated;

-- Switch for the detailed activity view (everyone's workouts, sets and activities). Off until you turn it on:
--   update public.admin_config set show_details = true;
create table if not exists public.admin_config (
  id           int primary key default 1 check (id = 1),
  show_details boolean not null default false
);
insert into public.admin_config (id) values (1) on conflict (id) do nothing;
alter table public.admin_config enable row level security;
revoke all on public.admin_config from public, anon, authenticated;

-- Turns a day key into a date, or null if it isn't one (so one bad row can't break the dashboard).
create or replace function public._safe_date(p text) returns date
language plpgsql immutable set search_path = '' as $$
begin
  if p !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  return p::date;
exception when others then
  return null;
end $$;
revoke execute on function public._safe_date(text) from public, anon, authenticated;

create or replace function public._jarr(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end;
$$;
revoke execute on function public._jarr(jsonb) from public, anon, authenticated;

create or replace function public.am_i_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke execute on function public.am_i_admin() from public, anon;
grant execute on function public.am_i_admin() to authenticated;

-- Everything the dashboard shows, in one call. Counts only: never the contents of anyone's workouts.
create or replace function public.admin_overview(p_tz text default 'UTC') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz    text := 'UTC';
  v_today date;
  v_week  date;
  v_out   jsonb;
begin
  if not exists (select 1 from public.admins where user_id = auth.uid()) then
    raise exception 'Not an admin' using errcode = '42501';
  end if;
  if exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then v_tz := p_tz; end if;
  v_today := (now() at time zone v_tz)::date;
  v_week  := v_today - (extract(isodow from v_today)::int - 1);

  with days as (
    select r.user_id, d.day,
      jsonb_array_length(public._jarr(r.data -> 'workout' -> 'exercises')) > 0 as workout,
      jsonb_array_length(public._jarr(r.data -> 'activities')) as acts,
      case when jsonb_typeof(r.data -> 'steps') = 'number' then (r.data ->> 'steps')::numeric else 0 end as steps,
      (select count(*) from jsonb_array_elements(public._jarr(r.data -> 'workout' -> 'exercises')) e
         cross join lateral jsonb_array_elements(public._jarr(e -> 'sets')) s
        where s -> 'done' = 'true'::jsonb) as sets_done
    from public.records r
    cross join lateral (select public._safe_date(r.key) as day) d
    where r.kind = 'day' and not r.deleted and jsonb_typeof(r.data) = 'object'
      and d.day is not null and d.day <= v_today + 1
  ),
  act as (
    select *, (workout or acts > 0 or steps >= 7500) as active from days
  ),
  per as (
    select user_id,
      count(*) filter (where workout)                                  as workouts,
      count(*) filter (where workout and day > v_today - 7)            as workouts_7,
      coalesce(sum(acts), 0)                                           as activities,
      coalesce(sum(sets_done), 0)                                      as sets_done,
      count(*) filter (where active and day > v_today - 7)             as active_7,
      count(*) filter (where active and day > v_today - 30)            as active_30,
      count(*) filter (where active and day >= v_week)                 as active_week,
      max(day) filter (where active)                                   as last_active,
      min(day) filter (where active)                                   as first_active,
      coalesce(array_agg(day order by day) filter (where active and day > v_today - 28), '{}') as recent
    from act group by user_id
  ),
  users as (
    select u.id, u.email, u.created_at, u.last_sign_in_at,
      coalesce(nullif(p.name, ''), nullif(s.data ->> 'name', '')) as name,
      p.emoji, coalesce(p.on_everyone, false) as on_everyone,
      s.data ->> 'weeklyGoal' as goal,
      coalesce(s.data -> 'setupDone' = 'true'::jsonb, false) as setup_done,
      (select max(x.updated_at) from public.records x where x.user_id = u.id) as last_sync,
      (select count(*) from public.team_members m where m.user_id = u.id) as teams,
      (select count(*) from public.feedback f where f.user_id = u.id) as feedback,
      (select count(*) from public.cheers c where c.from_user = u.id) as cheers_sent,
      coalesce(per.workouts, 0) as workouts, coalesce(per.workouts_7, 0) as workouts_7,
      coalesce(per.activities, 0) as activities, coalesce(per.sets_done, 0) as sets_done,
      coalesce(per.active_7, 0) as active_7, coalesce(per.active_30, 0) as active_30,
      coalesce(per.active_week, 0) as active_week,
      per.last_active, per.first_active, coalesce(per.recent, '{}') as recent,
      u.id = auth.uid() as is_me
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join public.records s on s.user_id = u.id and s.kind = 'settings' and s.key = 'main' and not s.deleted
    left join per on per.user_id = u.id
  )
  select jsonb_build_object(
    'today', v_today,
    'week_start', v_week,
    'tz', v_tz,
    'details_on', coalesce((select show_details from public.admin_config where id = 1), false),
    'users', coalesce((select jsonb_agg(to_jsonb(users) order by users.last_sync desc nulls last) from users), '[]'),
    'series', (
      select jsonb_agg(jsonb_build_object(
        'day', g.day,
        'active', (select count(distinct a.user_id) from act a where a.day = g.day and a.active),
        'workouts', (select count(*) from act a where a.day = g.day and a.workout),
        'signups', (select count(*) from auth.users u where (u.created_at at time zone v_tz)::date = g.day)
      ) order by g.day)
      from (select (v_today - i) as day from generate_series(0, 29) i) g
    ),
    'teams', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', t.name,
        'created_at', t.created_at,
        'owner', (select coalesce(nullif(p.name, ''), '—') from public.profiles p where p.user_id = t.owner),
        'members', (select count(*) from public.team_members m where m.team_id = t.id),
        'active_week', (select count(*) from public.team_members m
                         where m.team_id = t.id
                           and exists (select 1 from act a where a.user_id = m.user_id and a.active and a.day >= v_week))
      ) order by t.created_at desc)
      from public.teams t
    ), '[]'),
    'feedback', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select f.created_at, f.name, f.mood, f.message, f.app_version, f.device, u.email
        from public.feedback f left join auth.users u on u.id = f.user_id
        order by f.created_at desc limit 200
      ) x
    ), '[]')
  ) into v_out;
  return v_out;
end $$;

revoke execute on function public.admin_overview(text) from public, anon;
grant execute on function public.admin_overview(text) to authenticated;

-- Detailed view: what people logged (workouts with exercises and sets, activities, steps) between two days.
-- p_user = one person, or null for everyone. Only works while admin_config.show_details is on.
create or replace function public.admin_activity(p_user uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_out jsonb;
begin
  if not exists (select 1 from public.admins where user_id = auth.uid()) then
    raise exception 'Not an admin' using errcode = '42501';
  end if;
  if not coalesce((select show_details from public.admin_config where id = 1), false) then
    raise exception 'details_off';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'Pick a range of up to 62 days';
  end if;

  with d as (
    select r.user_id, x.day, r.data
    from public.records r
    cross join lateral (select public._safe_date(r.key) as day) x
    where r.kind = 'day' and not r.deleted and jsonb_typeof(r.data) = 'object'
      and (p_user is null or r.user_id = p_user)
      and x.day between p_from and p_to
  ),
  used as (
    select distinct d.user_id, e ->> 'exId' as ex
    from d cross join lateral jsonb_array_elements(public._jarr(d.data -> 'workout' -> 'exercises')) e
    where jsonb_typeof(e) = 'object'
  )
  select jsonb_build_object(
    'days', coalesce((select jsonb_agg(jsonb_build_object('user_id', d.user_id, 'day', d.day, 'data', d.data)
                                       order by d.day desc, d.user_id) from d), '[]'),
    'exercises', coalesce((select jsonb_object_agg(u.user_id::text || '|' || u.ex,
                                    jsonb_build_object('name', x.data ->> 'name', 'unit', x.data ->> 'unit'))
                             from used u
                             join public.records x on x.user_id = u.user_id and x.kind = 'exercise' and x.key = u.ex
                                                  and not x.deleted and jsonb_typeof(x.data) = 'object'), '{}')
  ) into v_out;
  return v_out;
end $$;

revoke execute on function public.admin_activity(uuid, date, date) from public, anon;
grant execute on function public.admin_activity(uuid, date, date) to authenticated;
