-- AI usage: server-only reservation (v5.3, lib/aiGuard.ts + lib/supabase-admin.ts).
--
-- Before: ai_usage_reserve(p_route, p_per_hour, p_per_day, p_global_per_day)
-- used auth.uid() and was executable by every signed-in user, so anyone could
-- call it with their own limits (only the hard ceilings below capped that).
-- After: the server passes the user id it got from the session, and only the
-- service role may execute the function. The app tries this 5-arg version and
-- counts in memory if it isn't there, so the code can deploy before or after
-- this migration.

drop function if exists public.ai_usage_reserve(text, int, int, int);

create or replace function public.ai_usage_reserve(
  p_user_id uuid,
  p_route text,
  p_per_hour int,
  p_per_day int,
  p_global_per_day int
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Hard ceilings, whatever the caller passes. Raise them here if AI_LIMITS
  -- (lib/aiLimits.ts) ever needs to go above them.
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
  if p_user_id is null then
    return jsonb_build_object('ok', false, 'scope', 'auth');
  end if;

  perform pg_advisory_xact_lock(hashtext('public.ai_usage_reserve'));

  until_tomorrow := ceil(extract(epoch from (day_start + interval '1 day' - now())))::int;

  select count(*) into global_day from public.ai_usage where created_at >= day_start;
  if global_day >= global_per_day then
    return jsonb_build_object('ok', false, 'scope', 'global', 'retry_after', until_tomorrow);
  end if;

  select count(*) into user_day from public.ai_usage
    where user_id = p_user_id and created_at >= day_start;
  if user_day >= per_day then
    return jsonb_build_object('ok', false, 'scope', 'day', 'retry_after', until_tomorrow);
  end if;

  select count(*) into user_hour from public.ai_usage
    where user_id = p_user_id and created_at > now() - interval '1 hour';
  if user_hour >= per_hour then
    -- A slot frees when the (user_hour - per_hour + 1)th oldest call ages out.
    select created_at + interval '1 hour' into frees_at from public.ai_usage
      where user_id = p_user_id and created_at > now() - interval '1 hour'
      order by created_at asc
      offset (user_hour - per_hour) limit 1;
    return jsonb_build_object('ok', false, 'scope', 'hour',
      'retry_after', greatest(1, ceil(extract(epoch from (frees_at - now())))::int));
  end if;

  insert into public.ai_usage (user_id, route) values (p_user_id, left(coalesce(p_route, ''), 64));
  -- Housekeeping: nothing older than the day + hour windows is ever read.
  delete from public.ai_usage where created_at < now() - interval '3 days';

  return jsonb_build_object('ok', true, 'user_hour', user_hour + 1, 'user_day', user_day + 1,
    'global_day', global_day + 1);
end;
$$;

-- Supabase grants new public functions to anon and authenticated by default;
-- take that back and allow the service role only.
revoke all on function public.ai_usage_reserve(uuid, text, int, int, int) from public, anon, authenticated;
grant execute on function public.ai_usage_reserve(uuid, text, int, int, int) to service_role;
