-- =====================================================================
--  QSI Fitness Challenge 2027 — database schema for Supabase
--  Run this whole file once in: Supabase dashboard -> SQL Editor -> New query
--  It is safe to run again (it drops and recreates functions/policies).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------

-- Invite codes. No RLS policies => nobody can read this table from the app.
-- Only the join_challenge() function below (security definer) can check it.
create table if not exists public.invite_codes (
  code        text primary key,
  note        text,
  created_at  timestamptz not null default now()
);

-- One profile per member. Created only through join_challenge().
create table if not exists public.profiles (
  id                   uuid primary key references auth.users(id) on delete cascade,
  display_name         text not null check (char_length(display_name) between 1 and 40),
  created_at           timestamptz not null default now()
);

-- Every registered set of reps.
create table if not exists public.entries (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  exercise    text not null check (exercise in ('crunch', 'squat', 'pushup')),
  reps        integer not null check (reps between 1 and 5000),
  variant     text check (variant is null or char_length(variant) <= 40),
  done_on     date not null,                       -- the member's local date
  created_at  timestamptz not null default now(),
  -- warm-up allowed from Dec 1 2026; challenge ends Apr 10 2027
  constraint entries_date_range check (done_on between date '2026-12-01' and date '2027-04-10')
);

create index if not exists entries_user_date_idx on public.entries (user_id, done_on);

-- ---------------------------------------------------------------------
-- 2. Row Level Security: each member only sees and changes their own data
-- ---------------------------------------------------------------------
alter table public.invite_codes enable row level security;
alter table public.profiles     enable row level security;
alter table public.entries      enable row level security;

drop policy if exists "profiles: read own"   on public.profiles;
drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: read own"   on public.profiles for select to authenticated using (id = auth.uid());
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "entries: read own"   on public.entries;
drop policy if exists "entries: insert own" on public.entries;
drop policy if exists "entries: delete own" on public.entries;
create policy "entries: read own" on public.entries for select to authenticated using (user_id = auth.uid());
create policy "entries: insert own" on public.entries for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid())
    -- no logging into the future (1 day slack for time zones)
    and done_on <= (now() at time zone 'utc')::date + 1
  );
create policy "entries: delete own" on public.entries for delete to authenticated using (user_id = auth.uid());

-- Tighten table privileges (defence in depth): anonymous visitors get nothing.
revoke all on public.invite_codes from anon, authenticated;
revoke all on public.profiles     from anon;
revoke all on public.entries      from anon;
revoke all on public.profiles     from authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
revoke all on public.entries from authenticated;
grant select, delete on public.entries to authenticated;
grant insert (exercise, reps, variant, done_on) on public.entries to authenticated;

-- ---------------------------------------------------------------------
-- 3. Functions the app calls
-- ---------------------------------------------------------------------

-- Join the challenge with an invite code (also used to change name later).
create or replace function public.join_challenge(p_code text, p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    if not exists (select 1 from public.invite_codes where code = trim(p_code)) then
      raise exception 'Invalid invite code';
    end if;
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 40 then
    raise exception 'Name must be 1-40 characters';
  end if;
  insert into public.profiles (id, display_name)
  values (auth.uid(), trim(p_name))
  on conflict (id) do update set display_name = excluded.display_name;
end;
$$;

-- Group totals (everyone, anonymous sums) — only for members.
-- Fair share: each person counts for at most 777 reps per week per exercise.
-- Weeks run Friday to Thursday from Jan 1; the last week (index 14, Apr 9-10) is 2 days = 222.
create or replace function public.group_stats()
returns table (members bigint, crunch bigint, squat bigint, pushup bigint)
language plpgsql
security definer
set search_path = public
stable
as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Members only';
  end if;
  return query
    select
      (select count(*) from public.profiles),
      coalesce(sum(d.reps) filter (where d.exercise = 'crunch'), 0)::bigint,
      coalesce(sum(d.reps) filter (where d.exercise = 'squat'),  0)::bigint,
      coalesce(sum(d.reps) filter (where d.exercise = 'pushup'), 0)::bigint
    from (
      select e.exercise,
             least(sum(e.reps), case when (e.done_on - date '2027-01-01') / 7 >= 14 then 222 else 777 end) as reps
      from public.entries e
      where e.done_on >= date '2027-01-01'
      group by e.user_id, (e.done_on - date '2027-01-01') / 7, e.exercise
    ) d;
end;
$$;

-- Correct a day: replace all of my entries for one exercise on one day with a single total.
-- Runs with the caller's own rights (security invoker), so the RLS rules above still apply.
create or replace function public.set_day_total(p_day date, p_exercise text, p_reps integer, p_variant text default null)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if p_reps < 0 or p_reps > 5000 then
    raise exception 'Reps must be between 0 and 5000';
  end if;
  delete from public.entries where user_id = auth.uid() and done_on = p_day and exercise = p_exercise;
  if p_reps > 0 then
    insert into public.entries (exercise, reps, variant, done_on) values (p_exercise, p_reps, nullif(p_variant, ''), p_day);
  end if;
end;
$$;

-- Delete my account and all my data.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();   -- cascades to profiles + entries
end;
$$;

revoke all on function public.join_challenge(text, text)       from public, anon;
revoke all on function public.group_stats()                    from public, anon;
drop function if exists public.leaderboard(date, date);
revoke all on function public.set_day_total(date, text, integer, text) from public, anon;
revoke all on function public.delete_my_account()              from public, anon;
grant execute on function public.join_challenge(text, text)    to authenticated;
grant execute on function public.group_stats()                 to authenticated;
grant execute on function public.set_day_total(date, text, integer, text) to authenticated;
grant execute on function public.delete_my_account()           to authenticated;

-- ---------------------------------------------------------------------
-- 4. Your invite code — CHANGE THIS to something long and hard to guess
-- ---------------------------------------------------------------------
-- insert into public.invite_codes (code, note) values ('QSI-change-me-7f3k9x', 'QSI group 2027');

-- ---------------------------------------------------------------------
-- 5. Celebration pictures (Goals Achieved page) — PRIVATE bucket
--    Upload files in Supabase dashboard -> Storage -> celebrations,
--    into the folders  emily/ , marttin/  and  finale/  (webp, png, jpg, gif, mp4, webm).
--    Only signed-in QSI members can view them (short-lived signed links);
--    they are never public on the internet or in the GitHub repo.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('celebrations', 'celebrations', false)
on conflict (id) do update set public = false;

drop policy if exists "celebrations: members read" on storage.objects;
create policy "celebrations: members read" on storage.objects for select to authenticated
  using (bucket_id = 'celebrations' and exists (select 1 from public.profiles p where p.id = auth.uid()));
