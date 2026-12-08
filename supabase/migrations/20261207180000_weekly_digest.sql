-- Weekly digest: per-user schedule and a send ledger.
--
-- digest_prefs: one row per user. A missing row means the defaults (on,
-- Sunday, 6 PM, the time zone captured at sign-up or America/New_York).
-- Users can read and edit only their own row.
--
-- digest_sends: one row per user per local ISO week. The unique constraint
-- makes every run idempotent: a rerun or retry finds the row and stops.
-- Written only by the server (service role); users can read their own rows,
-- the same as notification_log.
--
-- Existing opt-outs (profiles.digest_opt_out) are copied over, so nobody who
-- turned the summary off gets it again. profiles.digest_opt_out is left in
-- place and kept in sync by the app; nothing is deleted.

create table if not exists public.digest_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  enabled boolean not null default true,
  send_day smallint not null default 0 check (send_day between 0 and 6),   -- 0 = Sunday
  send_hour smallint not null default 18 check (send_hour between 0 and 23),
  timezone text not null default 'America/New_York' check (char_length(timezone) between 1 and 64),
  ignored_count smallint not null default 0,
  sunset_at timestamptz null,
  unsubscribed_at timestamptz null,
  updated_at timestamptz not null default now()
);

alter table public.digest_prefs enable row level security;
revoke all on table public.digest_prefs from anon;
revoke all on table public.digest_prefs from authenticated;
grant select on table public.digest_prefs to authenticated;
grant insert (user_id, enabled, send_day, send_hour, timezone, sunset_at, ignored_count, unsubscribed_at, updated_at) on table public.digest_prefs to authenticated;
grant update (enabled, send_day, send_hour, timezone, sunset_at, ignored_count, unsubscribed_at, updated_at) on table public.digest_prefs to authenticated;

drop policy if exists digest_prefs_select_own on public.digest_prefs;
create policy digest_prefs_select_own on public.digest_prefs for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists digest_prefs_insert_own on public.digest_prefs;
create policy digest_prefs_insert_own on public.digest_prefs for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists digest_prefs_update_own on public.digest_prefs;
create policy digest_prefs_update_own on public.digest_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table if not exists public.digest_sends (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  week_key text not null check (week_key ~ '^[0-9]{4}-W[0-9]{2}$'),
  kind text not null default 'digest' check (kind in ('digest', 'paused')),
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  attempts smallint not null default 0,
  resend_id text null,
  error text null check (error is null or char_length(error) <= 200),
  sent_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint digest_sends_user_week unique (user_id, week_key)
);

create index if not exists digest_sends_user_sent_idx on public.digest_sends (user_id, sent_at desc);

alter table public.digest_sends enable row level security;
revoke all on table public.digest_sends from anon;
revoke all on table public.digest_sends from authenticated;
grant select on table public.digest_sends to authenticated;
drop policy if exists digest_sends_select_own on public.digest_sends;
create policy digest_sends_select_own on public.digest_sends for select to authenticated using (user_id = (select auth.uid()));

-- Carry over existing opt-outs. Adds rows only; changes no existing data.
insert into public.digest_prefs (user_id, enabled, unsubscribed_at)
select p.id, false, now()
from public.profiles p
join auth.users u on u.id = p.id
where p.digest_opt_out is true
on conflict (user_id) do nothing;
