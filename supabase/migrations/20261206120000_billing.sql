-- Subscriptions (Stripe, test mode first) and per-user AI usage limits.
--
-- 1. subscriptions: one row per user, written only by the Stripe webhook and
--    the checkout route through the service role. Users can read their own.
-- 2. ai_usage: one row per user per calendar month (UTC), with a total, a
--    count for the current day and a count per AI feature. Users can read
--    their own; nobody but the service role can write.
-- 3. ai_global_daily: total AI calls per UTC day across all users, for the
--    spend guard. No client access at all.
-- 4. processed_stripe_events: webhook event ids already handled, so a replay
--    does nothing. No client access at all.
-- 5. reserve_ai_generation() and refund_ai_generation(): the only way counts
--    change. Reserve locks the global row and then the user's row, checks
--    every limit and adds one, all in one transaction, so concurrent
--    requests cannot pass the limit. The route refunds when Gemini fails.
--    Both run as the caller (no SECURITY DEFINER) and only the service role
--    may execute them, so a signed-in user cannot reset or inflate counts.
--
-- Nothing here deletes or changes existing data. Rollback:
-- supabase/rollback/20261206120000_billing_down.sql

create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  status text,
  price_id text,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  count integer not null default 0 check (count >= 0),
  day date not null default ((now() at time zone 'utc')::date),
  day_count integer not null default 0 check (day_count >= 0),
  advisor_count integer not null default 0 check (advisor_count >= 0),
  archetype_count integer not null default 0 check (archetype_count >= 0),
  outline_count integer not null default 0 check (outline_count >= 0),
  mock_interview_count integer not null default 0 check (mock_interview_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, period_start)
);
-- The primary key is the (user_id, period_start) index; this one serves
-- "latest month for a user" lookups.
create index if not exists ai_usage_user_period_idx on public.ai_usage (user_id, period_start desc);

create table if not exists public.ai_global_daily (
  day date primary key,
  count integer not null default 0 check (count >= 0)
);

create table if not exists public.processed_stripe_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;
alter table public.ai_usage enable row level security;
alter table public.ai_global_daily enable row level security;
alter table public.processed_stripe_events enable row level security;

drop policy if exists "Users read own subscription" on public.subscriptions;
create policy "Users read own subscription" on public.subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users read own AI usage" on public.ai_usage;
create policy "Users read own AI usage" on public.ai_usage
  for select to authenticated using ((select auth.uid()) = user_id);

-- No insert, update or delete policies, and no write grants either, so a
-- client cannot write even if a policy is added by mistake later.
revoke all on public.subscriptions, public.ai_usage, public.ai_global_daily, public.processed_stripe_events from anon, authenticated;
grant select on public.subscriptions, public.ai_usage to authenticated;
grant all on public.subscriptions, public.ai_usage, public.ai_global_daily, public.processed_stripe_events to service_role;

create or replace function public.reserve_ai_generation(
  p_user uuid,
  p_feature text,
  p_month_max integer,
  p_day_max integer,
  p_global_max integer
)
returns jsonb
language plpgsql
set search_path = public, pg_catalog
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_period date := date_trunc('month', now() at time zone 'utc')::date;
  v_global integer;
  v_row public.ai_usage%rowtype;
  v_day_count integer;
begin
  if p_feature not in ('advisor', 'archetype', 'outline', 'mock_interview') then
    raise exception 'unknown AI feature' using errcode = '22023';
  end if;

  -- Global row first, then the user's row: one lock order everywhere.
  insert into public.ai_global_daily (day) values (v_today) on conflict (day) do nothing;
  select count into v_global from public.ai_global_daily where day = v_today for update;

  insert into public.ai_usage (user_id, period_start, day) values (p_user, v_period, v_today)
    on conflict (user_id, period_start) do nothing;
  select * into v_row from public.ai_usage where user_id = p_user and period_start = v_period for update;

  v_day_count := case when v_row.day = v_today then v_row.day_count else 0 end;

  if v_global >= p_global_max then
    return jsonb_build_object('ok', false, 'reason', 'global', 'used', v_row.count, 'day_used', v_day_count, 'period_start', v_period);
  end if;
  if v_row.count >= p_month_max then
    return jsonb_build_object('ok', false, 'reason', 'month', 'used', v_row.count, 'day_used', v_day_count, 'period_start', v_period);
  end if;
  if v_day_count >= p_day_max then
    return jsonb_build_object('ok', false, 'reason', 'day', 'used', v_row.count, 'day_used', v_day_count, 'period_start', v_period);
  end if;

  update public.ai_usage set
    count = count + 1,
    day = v_today,
    day_count = v_day_count + 1,
    advisor_count = advisor_count + (p_feature = 'advisor')::int,
    archetype_count = archetype_count + (p_feature = 'archetype')::int,
    outline_count = outline_count + (p_feature = 'outline')::int,
    mock_interview_count = mock_interview_count + (p_feature = 'mock_interview')::int,
    updated_at = now()
  where user_id = p_user and period_start = v_period;

  update public.ai_global_daily set count = count + 1 where day = v_today;

  return jsonb_build_object('ok', true, 'used', v_row.count + 1, 'day_used', v_day_count + 1, 'period_start', v_period, 'day', v_today);
end;
$$;

-- Gives back one reservation after a provider error. Takes the period and
-- day the reservation was made in, so a call that fails just after midnight
-- or month end refunds the right row. Never goes below zero.
create or replace function public.refund_ai_generation(
  p_user uuid,
  p_feature text,
  p_period date,
  p_day date
)
returns void
language plpgsql
set search_path = public, pg_catalog
as $$
begin
  update public.ai_usage set
    count = greatest(count - 1, 0),
    day_count = case when day = p_day then greatest(day_count - 1, 0) else day_count end,
    advisor_count = greatest(advisor_count - (p_feature = 'advisor')::int, 0),
    archetype_count = greatest(archetype_count - (p_feature = 'archetype')::int, 0),
    outline_count = greatest(outline_count - (p_feature = 'outline')::int, 0),
    mock_interview_count = greatest(mock_interview_count - (p_feature = 'mock_interview')::int, 0),
    updated_at = now()
  where user_id = p_user and period_start = p_period;

  update public.ai_global_daily set count = greatest(count - 1, 0) where day = p_day;
end;
$$;

revoke execute on function public.reserve_ai_generation(uuid, text, integer, integer, integer) from public, anon, authenticated;
revoke execute on function public.refund_ai_generation(uuid, text, date, date) from public, anon, authenticated;
grant execute on function public.reserve_ai_generation(uuid, text, integer, integer, integer) to service_role;
grant execute on function public.refund_ai_generation(uuid, text, date, date) to service_role;
