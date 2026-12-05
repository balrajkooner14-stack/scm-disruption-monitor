-- AI usage counting for per-user and global limits (v5.2, lib/aiGuard.ts).
-- One row per real Gemini model call (cache hits are never recorded).
-- Rows are written only by ai_usage_reserve(); users can read their own.

create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  route text not null,
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);
create index if not exists ai_usage_created_idx on public.ai_usage (created_at);

alter table public.ai_usage enable row level security;

drop policy if exists "ai_usage_select_own" on public.ai_usage;
create policy "ai_usage_select_own" on public.ai_usage
  for select to authenticated
  using ((select auth.uid()) = user_id);
-- No insert/update/delete policies: writes go through ai_usage_reserve() only.

-- Checks the global (UTC day), per-user day (UTC) and per-user rolling-hour
-- limits, and records the call if all pass — atomically, under an advisory
-- lock so concurrent requests can't both take the last slot.
--
-- The limits come from lib/aiLimits.ts (AI_LIMITS). Because any signed-in user
-- can call this function directly with their own session, the passed limits
-- are clamped to hard ceilings here, so one account can never record more
-- than 120 calls an hour or 500 a day, whatever it passes. Raise the ceilings
-- here if AI_LIMITS ever needs to go above them.
create or replace function public.ai_usage_reserve(
  p_route text,
  p_per_hour int,
  p_per_day int,
  p_global_per_day int
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  per_hour int := least(greatest(p_per_hour, 0), 120);
  per_day int := least(greatest(p_per_day, 0), 500);
  global_per_day int := least(greatest(p_global_per_day, 0), 10000);
  day_start timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  until_tomorrow int;
  global_day int;
  user_day int;
  user_hour int;
  frees_at timestamptz;
begin
  if uid is null then
    return jsonb_build_object('ok', false, 'scope', 'auth');
  end if;

  perform pg_advisory_xact_lock(hashtext('public.ai_usage_reserve'));

  until_tomorrow := ceil(extract(epoch from (day_start + interval '1 day' - now())))::int;

  select count(*) into global_day from public.ai_usage where created_at >= day_start;
  if global_day >= global_per_day then
    return jsonb_build_object('ok', false, 'scope', 'global', 'retry_after', until_tomorrow);
  end if;

  select count(*) into user_day from public.ai_usage where user_id = uid and created_at >= day_start;
  if user_day >= per_day then
    return jsonb_build_object('ok', false, 'scope', 'day', 'retry_after', until_tomorrow);
  end if;

  select count(*) into user_hour from public.ai_usage
    where user_id = uid and created_at > now() - interval '1 hour';
  if user_hour >= per_hour then
    -- A slot frees when the (user_hour - per_hour + 1)th oldest call ages out.
    select created_at + interval '1 hour' into frees_at from public.ai_usage
      where user_id = uid and created_at > now() - interval '1 hour'
      order by created_at asc
      offset (user_hour - per_hour) limit 1;
    return jsonb_build_object('ok', false, 'scope', 'hour',
      'retry_after', greatest(1, ceil(extract(epoch from (frees_at - now())))::int));
  end if;

  insert into public.ai_usage (user_id, route) values (uid, left(coalesce(p_route, ''), 64));
  -- Housekeeping: nothing older than the day + hour windows is ever read.
  delete from public.ai_usage where created_at < now() - interval '3 days';

  return jsonb_build_object('ok', true, 'user_hour', user_hour + 1, 'user_day', user_day + 1,
    'global_day', global_day + 1);
end;
$$;

revoke all on function public.ai_usage_reserve(text, int, int, int) from public, anon;
grant execute on function public.ai_usage_reserve(text, int, int, int) to authenticated;
