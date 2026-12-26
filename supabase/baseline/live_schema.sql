-- ClinicLog MD: schema-only baseline of the live database (public and private schemas).
--
-- Generated 2026-12-26 from the live catalog with read-only queries (pg_get_*def,
-- information_schema). Structure only: no rows, no secrets. private.app_config
-- values (billing flag, rate limit secret hash) are deliberately left out.
--
-- Why it exists: four early migrations were applied in the dashboard and never
-- saved, so supabase/migrations alone cannot rebuild the database. This file is
-- what the RLS red team test (tests/rls/) loads, and the starting point for a
-- restore drill (RESTORE_DRILL.md). It expects the Supabase roles (anon,
-- authenticated, service_role) and auth.users / auth.uid() / auth.role() to exist.
-- Regenerate after schema changes; scripts/rls-check.mjs compares it to the
-- migrations.

create schema if not exists private;
create sequence if not exists public.page_visits_id_seq;

-- ── Tables ─────────────────────────────────────────────────────────────────
create table if not exists private.app_config (
  key text not null,
  value text not null
);

create table if not exists public.ai_global_daily (
  day date not null,
  count integer default 0 not null
);

create table if not exists public.ai_safety_events (
  id bigint generated always as identity not null,
  feature text not null,
  event_type text not null,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.ai_usage (
  user_id uuid not null,
  period_start date not null,
  count integer default 0 not null,
  day date default ((now() AT TIME ZONE 'utc'::text))::date not null,
  day_count integer default 0 not null,
  advisor_count integer default 0 not null,
  archetype_count integer default 0 not null,
  outline_count integer default 0 not null,
  mock_interview_count integer default 0 not null,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.auth_rate_limits (
  key text not null,
  action text not null,
  count integer default 0 not null,
  reset_at timestamp with time zone not null
);

create table if not exists public.digest_prefs (
  user_id uuid default auth.uid() not null,
  enabled boolean default true not null,
  send_day smallint default 0 not null,
  send_hour smallint default 18 not null,
  timezone text default 'America/New_York'::text not null,
  ignored_count smallint default 0 not null,
  sunset_at timestamp with time zone,
  unsubscribed_at timestamp with time zone,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.digest_sends (
  id bigint generated always as identity not null,
  user_id uuid not null,
  week_key text not null,
  kind text default 'digest'::text not null,
  status text default 'pending'::text not null,
  attempts smallint default 0 not null,
  resend_id text,
  error text,
  sent_at timestamp with time zone,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.experiences (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  title text not null,
  organization text not null,
  type text not null,
  start_date date not null,
  end_date date,
  hours numeric(6,1) not null,
  description text,
  reflection text,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table if not exists public.fee_waivers (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  name text not null,
  amount_saved numeric(10,2),
  status text default 'Not Applied'::text not null,
  deadline date,
  notes text,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.feedback (
  id uuid default gen_random_uuid() not null,
  user_id uuid default auth.uid() not null,
  kind text not null,
  message text not null,
  page text,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.finding_dismissals (
  user_id uuid default auth.uid() not null,
  finding_key text not null,
  dismissed_until timestamp with time zone,
  permanent boolean default false not null,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.gap_year_data (
  user_id uuid not null,
  target_cycle_year integer,
  goals jsonb default '[]'::jsonb,
  monthly_log jsonb default '{}'::jsonb,
  milestones jsonb default '{}'::jsonb,
  updated_at timestamp with time zone default now()
);

create table if not exists public.interviews (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  school_name text not null,
  format text default 'Traditional'::text not null,
  interview_date date,
  status text default 'Scheduled'::text not null,
  reflection text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.notification_log (
  id bigint generated always as identity not null,
  user_id uuid not null,
  kind text not null,
  sent_at timestamp with time zone default now() not null,
  send_day date default ((now() AT TIME ZONE 'utc'::text))::date not null,
  status text default 'pending'::text not null
);

create table if not exists public.notification_prefs (
  user_id uuid default auth.uid() not null,
  reminders_enabled boolean default false not null,
  gap_days smallint default 14 not null,
  pause_in_breaks boolean default true not null,
  unsubscribed_at timestamp with time zone,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.page_visits (
  id bigint default nextval('public.page_visits_id_seq'::regclass) not null,
  user_id uuid,
  path text not null,
  visited_at timestamp with time zone default now() not null
);

create table if not exists public.postbacc_courses (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  name text not null,
  semester text,
  credits numeric not null,
  grade text not null,
  is_bcpm boolean default false,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.postbacc_profile (
  user_id uuid not null,
  program_type text,
  gpa_goal numeric default 3.7,
  bcpm_goal numeric default 3.7,
  notes text,
  updated_at timestamp with time zone default now()
);

create table if not exists public.processed_stripe_events (
  id text not null,
  type text not null,
  processed_at timestamp with time zone default now() not null
);

create table if not exists public.profiles (
  id uuid not null,
  full_name text,
  undergraduate_school text,
  graduation_year integer,
  intended_specialty text,
  onboarding_complete boolean default false,
  archetype_id text,
  archetype_data jsonb,
  archetype_generated_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  committee_letter_required boolean default false,
  committee_letter_status text default 'Not Started'::text,
  committee_letter_notes text,
  referral_code text,
  amcas_target_date date,
  theme text default 'light'::text,
  last_recap_month text,
  digest_opt_out boolean default false not null,
  legal_version text,
  legal_accepted_at timestamp with time zone
);

create table if not exists public.recommendations (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  recommender_name text not null,
  relationship text,
  date_requested date,
  status text default 'Requested'::text not null,
  assigned_schools jsonb default '[]'::jsonb not null,
  notes text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.referrals (
  id uuid default gen_random_uuid() not null,
  referrer_id uuid not null,
  referred_user_id uuid not null,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.school_applications (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  school_name text not null,
  school_id text,
  status text default 'Target'::text not null,
  secondary_prompt text,
  word_limit integer,
  secondary_status text default 'Not Started'::text not null,
  deadline date,
  secondary_fee numeric default 0,
  fee_waiver_status text default 'None'::text,
  notes text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.story_submissions (
  id uuid default gen_random_uuid() not null,
  name text not null,
  undergrad_school text not null,
  medical_school text not null,
  background text not null,
  quote text not null,
  submitted_at timestamp with time zone default now() not null,
  reviewed boolean default false,
  consent_at timestamp with time zone
);

create table if not exists public.subscriptions (
  user_id uuid not null,
  stripe_customer_id text,
  stripe_subscription_id text,
  status text,
  price_id text,
  plan text default 'free'::text not null,
  current_period_end timestamp with time zone,
  cancel_at_period_end boolean default false not null,
  updated_at timestamp with time zone default now() not null,
  current_period_start timestamp with time zone,
  terms_version text,
  terms_accepted_at timestamp with time zone
);

create table if not exists public.support_messages (
  id uuid default gen_random_uuid() not null,
  user_id uuid,
  name text,
  email text not null,
  topic text not null,
  message text not null,
  status text default 'new'::text not null,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.tour_progress (
  user_id uuid default auth.uid() not null,
  module_id text not null,
  status text not null,
  last_step smallint default 0 not null,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.user_breaks (
  id uuid default gen_random_uuid() not null,
  user_id uuid default auth.uid() not null,
  start_date date not null,
  end_date date not null,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.user_rate_limits (
  user_id uuid not null,
  action text not null,
  count integer default 0 not null,
  reset_at timestamp with time zone not null
);

create table if not exists public.waitlist_updates (
  id uuid default gen_random_uuid() not null,
  interview_id uuid not null,
  user_id uuid not null,
  update_date date default CURRENT_DATE not null,
  note text,
  created_at timestamp with time zone default now() not null
);

-- ── Keys, checks, unique ───────────────────────────────────────────────────
alter table private.app_config add constraint app_config_pkey PRIMARY KEY (key);
alter table public.ai_global_daily add constraint ai_global_daily_count_check CHECK ((count >= 0));
alter table public.ai_global_daily add constraint ai_global_daily_pkey PRIMARY KEY (day);
alter table public.ai_safety_events add constraint ai_safety_events_event_type_check CHECK ((event_type = ANY (ARRAY['crisis_blocked'::text, 'crisis_note'::text, 'output_blocked'::text, 'model_blocked'::text])));
alter table public.ai_safety_events add constraint ai_safety_events_feature_check CHECK ((feature = ANY (ARRAY['advisor'::text, 'archetype'::text, 'outline'::text, 'mock_interview'::text])));
alter table public.ai_safety_events add constraint ai_safety_events_pkey PRIMARY KEY (id);
alter table public.ai_usage add constraint ai_usage_advisor_count_check CHECK ((advisor_count >= 0));
alter table public.ai_usage add constraint ai_usage_archetype_count_check CHECK ((archetype_count >= 0));
alter table public.ai_usage add constraint ai_usage_count_check CHECK ((count >= 0));
alter table public.ai_usage add constraint ai_usage_day_count_check CHECK ((day_count >= 0));
alter table public.ai_usage add constraint ai_usage_mock_interview_count_check CHECK ((mock_interview_count >= 0));
alter table public.ai_usage add constraint ai_usage_outline_count_check CHECK ((outline_count >= 0));
alter table public.ai_usage add constraint ai_usage_pkey PRIMARY KEY (user_id, period_start);
alter table public.auth_rate_limits add constraint auth_rate_limits_pkey PRIMARY KEY (key, action);
alter table public.digest_prefs add constraint digest_prefs_pkey PRIMARY KEY (user_id);
alter table public.digest_prefs add constraint digest_prefs_send_day_check CHECK (((send_day >= 0) AND (send_day <= 6)));
alter table public.digest_prefs add constraint digest_prefs_send_hour_check CHECK (((send_hour >= 0) AND (send_hour <= 23)));
alter table public.digest_prefs add constraint digest_prefs_timezone_check CHECK (((char_length(timezone) >= 1) AND (char_length(timezone) <= 64)));
alter table public.digest_sends add constraint digest_sends_error_check CHECK (((error IS NULL) OR (char_length(error) <= 200)));
alter table public.digest_sends add constraint digest_sends_kind_check CHECK ((kind = ANY (ARRAY['digest'::text, 'paused'::text])));
alter table public.digest_sends add constraint digest_sends_pkey PRIMARY KEY (id);
alter table public.digest_sends add constraint digest_sends_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'sent'::text, 'failed'::text, 'skipped'::text])));
alter table public.digest_sends add constraint digest_sends_user_week UNIQUE (user_id, week_key);
alter table public.digest_sends add constraint digest_sends_week_key_check CHECK ((week_key ~ '^[0-9]{4}-W[0-9]{2}$'::text));
alter table public.experiences add constraint experiences_hours_check CHECK ((hours > (0)::numeric));
alter table public.experiences add constraint experiences_pkey PRIMARY KEY (id);
alter table public.experiences add constraint experiences_type_check CHECK ((type = ANY (ARRAY['shadowing'::text, 'volunteer'::text, 'clinical_work'::text, 'research'::text, 'other'::text])));
alter table public.fee_waivers add constraint fee_waivers_pkey PRIMARY KEY (id);
alter table public.feedback add constraint feedback_kind_check CHECK ((kind = ANY (ARRAY['problem'::text, 'idea'::text, 'cancel'::text])));
alter table public.feedback add constraint feedback_message_check CHECK (((char_length(message) >= 1) AND (char_length(message) <= 1000)));
alter table public.feedback add constraint feedback_page_check CHECK (((page IS NULL) OR (char_length(page) <= 200)));
alter table public.feedback add constraint feedback_pkey PRIMARY KEY (id);
alter table public.finding_dismissals add constraint finding_dismissals_check CHECK ((permanent OR (dismissed_until IS NOT NULL)));
alter table public.finding_dismissals add constraint finding_dismissals_finding_key_check CHECK ((finding_key ~ '^[a-z0-9:_+-]{1,200}$'::text));
alter table public.finding_dismissals add constraint finding_dismissals_pkey PRIMARY KEY (user_id, finding_key);
alter table public.gap_year_data add constraint gap_year_data_pkey PRIMARY KEY (user_id);
alter table public.interviews add constraint interviews_format_check CHECK ((format = ANY (ARRAY['MMI'::text, 'Traditional'::text])));
alter table public.interviews add constraint interviews_pkey PRIMARY KEY (id);
alter table public.interviews add constraint interviews_status_check CHECK ((status = ANY (ARRAY['Scheduled'::text, 'Completed'::text, 'Waitlisted'::text, 'Accepted'::text, 'Rejected'::text])));
alter table public.notification_log add constraint notification_log_kind_check CHECK ((kind = 'gap_reminder'::text));
alter table public.notification_log add constraint notification_log_pkey PRIMARY KEY (id);
alter table public.notification_log add constraint notification_log_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'sent'::text, 'failed'::text, 'skipped'::text])));
alter table public.notification_prefs add constraint notification_prefs_gap_days_check CHECK ((gap_days = ANY (ARRAY[7, 14, 30])));
alter table public.notification_prefs add constraint notification_prefs_pkey PRIMARY KEY (user_id);
alter table public.page_visits add constraint page_visits_path_len CHECK (((char_length(path) >= 1) AND (char_length(path) <= 120)));
alter table public.page_visits add constraint page_visits_pkey PRIMARY KEY (id);
alter table public.postbacc_courses add constraint postbacc_courses_pkey PRIMARY KEY (id);
alter table public.postbacc_profile add constraint postbacc_profile_pkey PRIMARY KEY (user_id);
alter table public.processed_stripe_events add constraint processed_stripe_events_pkey PRIMARY KEY (id);
alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);
alter table public.recommendations add constraint recommendations_pkey PRIMARY KEY (id);
alter table public.recommendations add constraint recommendations_status_check CHECK ((status = ANY (ARRAY['Requested'::text, 'In Progress'::text, 'Submitted'::text])));
alter table public.referrals add constraint referrals_no_self_referral CHECK ((referrer_id <> referred_user_id));
alter table public.referrals add constraint referrals_pkey PRIMARY KEY (id);
alter table public.referrals add constraint referrals_referred_user_id_key UNIQUE (referred_user_id);
alter table public.school_applications add constraint school_applications_fee_waiver_status_check CHECK ((fee_waiver_status = ANY (ARRAY['None'::text, 'Requested'::text, 'Approved'::text, 'Denied'::text])));
alter table public.school_applications add constraint school_applications_pkey PRIMARY KEY (id);
alter table public.school_applications add constraint school_applications_secondary_status_check CHECK ((secondary_status = ANY (ARRAY['Not Started'::text, 'Draft'::text, 'Submitted'::text])));
alter table public.school_applications add constraint school_applications_status_check CHECK ((status = ANY (ARRAY['Target'::text, 'Applying'::text])));
alter table public.school_applications add constraint school_applications_user_id_school_name_key UNIQUE (user_id, school_name);
alter table public.story_submissions add constraint story_submissions_len CHECK ((((char_length(name) >= 1) AND (char_length(name) <= 120)) AND (char_length(undergrad_school) <= 160) AND ((char_length(medical_school) >= 1) AND (char_length(medical_school) <= 160)) AND (char_length(background) <= 2000) AND (char_length(quote) <= 2000)));
alter table public.story_submissions add constraint story_submissions_pkey PRIMARY KEY (id);
alter table public.subscriptions add constraint subscriptions_pkey PRIMARY KEY (user_id);
alter table public.subscriptions add constraint subscriptions_plan_check CHECK ((plan = ANY (ARRAY['free'::text, 'pro'::text])));
alter table public.subscriptions add constraint subscriptions_stripe_customer_id_key UNIQUE (stripe_customer_id);
alter table public.subscriptions add constraint subscriptions_stripe_subscription_id_key UNIQUE (stripe_subscription_id);
alter table public.support_messages add constraint support_messages_email_check CHECK (((char_length(email) >= 3) AND (char_length(email) <= 320)));
alter table public.support_messages add constraint support_messages_message_check CHECK (((char_length(message) >= 1) AND (char_length(message) <= 2000)));
alter table public.support_messages add constraint support_messages_name_check CHECK (((name IS NULL) OR (char_length(name) <= 100)));
alter table public.support_messages add constraint support_messages_pkey PRIMARY KEY (id);
alter table public.support_messages add constraint support_messages_status_check CHECK ((status = ANY (ARRAY['new'::text, 'open'::text, 'answered'::text, 'closed'::text, 'spam'::text])));
alter table public.support_messages add constraint support_messages_topic_check CHECK ((topic = ANY (ARRAY['bug'::text, 'account'::text, 'data'::text, 'feedback'::text, 'other'::text])));
alter table public.tour_progress add constraint tour_progress_last_step_check CHECK (((last_step >= 0) AND (last_step <= 20)));
alter table public.tour_progress add constraint tour_progress_module_id_check CHECK ((module_id ~ '^_?[a-z][a-z0-9_-]{0,39}$'::text));
alter table public.tour_progress add constraint tour_progress_pkey PRIMARY KEY (user_id, module_id);
alter table public.tour_progress add constraint tour_progress_status_check CHECK ((status = ANY (ARRAY['not_started'::text, 'in_progress'::text, 'completed'::text, 'dismissed'::text])));
alter table public.user_breaks add constraint user_breaks_check CHECK ((end_date >= start_date));
alter table public.user_breaks add constraint user_breaks_check1 CHECK (((end_date - start_date) <= 400));
alter table public.user_breaks add constraint user_breaks_end_date_check CHECK (((end_date >= '2015-01-01'::date) AND (end_date <= '2100-01-01'::date)));
alter table public.user_breaks add constraint user_breaks_pkey PRIMARY KEY (id);
alter table public.user_breaks add constraint user_breaks_start_date_check CHECK (((start_date >= '2015-01-01'::date) AND (start_date <= '2100-01-01'::date)));
alter table public.user_rate_limits add constraint user_rate_limits_pkey PRIMARY KEY (user_id, action);
alter table public.waitlist_updates add constraint waitlist_updates_pkey PRIMARY KEY (id);

-- ── Foreign keys ───────────────────────────────────────────────────────────
alter table public.ai_usage add constraint ai_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.digest_prefs add constraint digest_prefs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.digest_sends add constraint digest_sends_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.experiences add constraint experiences_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.fee_waivers add constraint fee_waivers_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.feedback add constraint feedback_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.finding_dismissals add constraint finding_dismissals_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.gap_year_data add constraint gap_year_data_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.interviews add constraint interviews_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.notification_log add constraint notification_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.notification_prefs add constraint notification_prefs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.page_visits add constraint page_visits_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.postbacc_courses add constraint postbacc_courses_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.postbacc_profile add constraint postbacc_profile_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.recommendations add constraint recommendations_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.referrals add constraint referrals_referred_user_id_fkey FOREIGN KEY (referred_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.referrals add constraint referrals_referrer_id_fkey FOREIGN KEY (referrer_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.school_applications add constraint school_applications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.subscriptions add constraint subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.support_messages add constraint support_messages_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.tour_progress add constraint tour_progress_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.user_breaks add constraint user_breaks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.user_rate_limits add constraint user_rate_limits_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.waitlist_updates add constraint waitlist_updates_interview_id_fkey FOREIGN KEY (interview_id) REFERENCES public.interviews(id) ON DELETE CASCADE;
alter table public.waitlist_updates add constraint waitlist_updates_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- ── Indexes ────────────────────────────────────────────────────────────────
CREATE INDEX ai_usage_user_period_idx ON public.ai_usage USING btree (user_id, period_start DESC);
CREATE INDEX digest_sends_user_sent_idx ON public.digest_sends USING btree (user_id, sent_at DESC);
CREATE UNIQUE INDEX notification_log_one_per_day ON public.notification_log USING btree (user_id, kind, send_day);
CREATE INDEX notification_log_user_sent ON public.notification_log USING btree (user_id, sent_at DESC);
CREATE INDEX page_visits_path_idx ON public.page_visits USING btree (path);
CREATE INDEX page_visits_visited_at_idx ON public.page_visits USING btree (visited_at DESC);
CREATE UNIQUE INDEX profiles_referral_code_key ON public.profiles USING btree (referral_code) WHERE (referral_code IS NOT NULL);
CREATE INDEX support_messages_created_idx ON public.support_messages USING btree (created_at DESC);
CREATE INDEX support_messages_user_idx ON public.support_messages USING btree (user_id);
CREATE INDEX user_breaks_user ON public.user_breaks USING btree (user_id);

-- ── Row level security ─────────────────────────────────────────────────────
alter table private.app_config enable row level security;
alter table public.ai_global_daily enable row level security;
alter table public.ai_safety_events enable row level security;
alter table public.ai_usage enable row level security;
alter table public.auth_rate_limits enable row level security;
alter table public.digest_prefs enable row level security;
alter table public.digest_sends enable row level security;
alter table public.experiences enable row level security;
alter table public.fee_waivers enable row level security;
alter table public.feedback enable row level security;
alter table public.finding_dismissals enable row level security;
alter table public.gap_year_data enable row level security;
alter table public.interviews enable row level security;
alter table public.notification_log enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.page_visits enable row level security;
alter table public.postbacc_courses enable row level security;
alter table public.postbacc_profile enable row level security;
alter table public.processed_stripe_events enable row level security;
alter table public.profiles enable row level security;
alter table public.recommendations enable row level security;
alter table public.referrals enable row level security;
alter table public.school_applications enable row level security;
alter table public.story_submissions enable row level security;
alter table public.subscriptions enable row level security;
alter table public.support_messages enable row level security;
alter table public.tour_progress enable row level security;
alter table public.user_breaks enable row level security;
alter table public.user_rate_limits enable row level security;
alter table public.waitlist_updates enable row level security;

-- ── Functions (before policies: policies call has_pro_access) ──────────────
CREATE OR REPLACE FUNCTION public.accept_legal(p_version text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_version is null or p_version !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'invalid version' using errcode = '22023';
  end if;
  update public.profiles
     set legal_version = p_version, legal_accepted_at = now()
   where id = v_uid;
  update auth.users
     set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('legal_version', p_version)
   where id = v_uid;
end;
$function$;

-- The owner's email is stored here only as the admin gate, exactly as live.
CREATE OR REPLACE FUNCTION public.admin_insights()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  result jsonb;
begin
  if not exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and lower(u.email) = 'jadmaazouzi1@gmail.com'
      and u.email_confirmed_at is not null
  ) then
    raise exception 'not authorized';
  end if;

  select jsonb_build_object(
    'total_users',   (select count(*) from public.profiles),
    'total_hours',   coalesce((select sum(hours) from public.experiences), 0),
    'total_entries', (select count(*) from public.experiences),
    'weekly_active', (
      select count(distinct user_id) from public.experiences
      where created_at > now() - interval '7 days'
    ),
    'top_pages', coalesce((
      select jsonb_agg(row_to_json(t))
      from (
        select path, count(*) as visits
        from public.page_visits
        where visited_at > now() - interval '30 days'
        group by path order by count(*) desc limit 10
      ) t
    ), '[]'::jsonb),
    'signups_over_time', coalesce((
      select jsonb_agg(row_to_json(s))
      from (
        select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day,
               count(*) as signups
        from public.profiles
        where created_at > now() - interval '90 days'
        group by 1 order by 1
      ) s
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.check_auth_rate_limit(p_key text, p_action text, p_max integer, p_window_secs integer, p_secret text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_hash text;
  v_count integer;
  v_reset timestamptz;
begin
  select value into v_hash from private.app_config where key = 'rate_limit_secret_sha256';
  if v_hash is null or p_secret is null
     or encode(sha256(convert_to(p_secret, 'UTF8')), 'hex') <> v_hash then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_key is null or length(p_key) = 0 or length(p_key) > 320
     or p_action is null or length(p_action) > 64
     or p_max < 1 or p_window_secs < 1 or p_window_secs > 604800 then
    return jsonb_build_object('allowed', true, 'remaining', p_max);
  end if;

  insert into public.auth_rate_limits (key, action, count, reset_at)
  values (p_key, p_action, 1, now() + make_interval(secs => p_window_secs))
  on conflict (key, action) do update set
    count = case when auth_rate_limits.reset_at < now()
                 then 1 else auth_rate_limits.count + 1 end,
    reset_at = case when auth_rate_limits.reset_at < now()
                    then now() + make_interval(secs => p_window_secs)
                    else auth_rate_limits.reset_at end
  returning count, reset_at into v_count, v_reset;

  return jsonb_build_object(
    'allowed', v_count <= p_max,
    'remaining', greatest(p_max - v_count, 0),
    'reset_at', v_reset
  );
end $function$;

CREATE OR REPLACE FUNCTION public.check_user_rate_limit(p_action text, p_max integer, p_window_secs integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_count integer;
  v_reset timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('allowed', false, 'remaining', 0, 'error', 'unauthenticated');
  end if;

  insert into user_rate_limits (user_id, action, count, reset_at)
  values (v_uid, p_action, 1, now() + make_interval(secs => p_window_secs))
  on conflict (user_id, action) do update set
    count = case when user_rate_limits.reset_at < now()
                 then 1 else user_rate_limits.count + 1 end,
    reset_at = case when user_rate_limits.reset_at < now()
                    then now() + make_interval(secs => p_window_secs)
                    else user_rate_limits.reset_at end
  returning count, reset_at into v_count, v_reset;

  return jsonb_build_object(
    'allowed', v_count <= p_max,
    'remaining', greatest(p_max - v_count, 0),
    'reset_at', v_reset
  );
end $function$;

CREATE OR REPLACE FUNCTION public.claim_referral(p_code text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_referrer uuid;
begin
  if v_uid is null or p_code is null or length(p_code) > 12 then
    return false;
  end if;

  if not exists (
    select 1 from auth.users u
    where u.id = v_uid
      and u.email_confirmed_at is not null
      and u.created_at > now() - interval '14 days'
  ) then
    return false;
  end if;

  select id into v_referrer from public.profiles where referral_code = upper(p_code);
  if v_referrer is null or v_referrer = v_uid then
    return false;
  end if;

  insert into public.referrals (referrer_id, referred_user_id)
  values (v_referrer, v_uid)
  on conflict (referred_user_id) do nothing;
  return found;
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_my_account()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_email text;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select lower(email) into v_email from auth.users where id = v_uid;
  delete from public.page_visits where user_id = v_uid;
  if v_email is not null then
    delete from public.auth_rate_limits where key = 'email:' || v_email;
    delete from public.support_messages where user_id is null and lower(email) = v_email;
  end if;
  delete from auth.users where id = v_uid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_break_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
begin
  perform pg_advisory_xact_lock(hashtext('user_breaks:' || new.user_id::text));
  if (select count(*) from public.user_breaks where user_id = new.user_id) >= 20 then
    raise exception 'break limit reached' using errcode = 'check_violation';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.has_pro_access()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_sub record;
  v_created timestamptz;
begin
  if coalesce((select value from private.app_config where key = 'billing_enforced'), 'false') <> 'true' then
    return true;
  end if;
  if v_uid is null then
    return false;
  end if;

  select status, current_period_start, current_period_end into v_sub
  from public.subscriptions where user_id = v_uid;
  if found then
    if v_sub.status in ('active', 'trialing') then
      return true;
    end if;
    if v_sub.status = 'past_due'
       and coalesce(v_sub.current_period_start, v_sub.current_period_end) is not null
       and now() < coalesce(v_sub.current_period_start, v_sub.current_period_end) + interval '7 days' then
      return true;
    end if;
  end if;

  select created_at into v_created from public.profiles where id = v_uid;
  if v_created is not null and v_created < timestamptz '2026-12-07 00:00:00+00' and now() < timestamptz '2027-03-01 00:00:00+00' then
    return true;
  end if;
  return false;
end;
$function$;

CREATE OR REPLACE FUNCTION public.guard_school_application_pro_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if (select auth.role()) is distinct from 'authenticated' or public.has_pro_access() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.secondary_prompt is not null or new.word_limit is not null or new.deadline is not null
       or new.notes is not null or coalesce(new.secondary_fee, 0) <> 0
       or coalesce(new.secondary_status, 'Not Started') <> 'Not Started'
       or coalesce(new.fee_waiver_status, 'None') <> 'None' then
      raise exception 'Secondary essays and application details are part of Pro.' using errcode = '42501';
    end if;
  elsif new.secondary_prompt is distinct from old.secondary_prompt
     or new.word_limit is distinct from old.word_limit
     or new.secondary_status is distinct from old.secondary_status
     or new.deadline is distinct from old.deadline
     or new.secondary_fee is distinct from old.secondary_fee
     or new.fee_waiver_status is distinct from old.fee_waiver_status
     or new.notes is distinct from old.notes then
    raise exception 'Secondary essays and application details are part of Pro.' using errcode = '42501';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_version text := new.raw_user_meta_data ->> 'legal_version';
begin
  if v_version is not null and v_version !~ '^\d{4}-\d{2}-\d{2}$' then
    v_version := null;
  end if;
  insert into public.profiles (id, legal_version, legal_accepted_at)
  values (new.id, v_version, case when v_version is null then null else now() end);
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.log_ai_safety_event(p_feature text, p_event text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
  insert into public.ai_safety_events (feature, event_type) values (p_feature, p_event);
$function$;

CREATE OR REPLACE FUNCTION public.mark_billing_enforced()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into private.app_config (key, value) values ('billing_enforced', 'true')
  on conflict (key) do update set value = 'true';
$function$;

CREATE OR REPLACE FUNCTION public.public_stats()
 RETURNS TABLE(total_hours numeric, total_users bigint)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
  select
    coalesce((select sum(hours) from public.experiences), 0)::numeric,
    (select count(*) from public.profiles)::bigint;
$function$;

CREATE OR REPLACE FUNCTION public.purge_expired_data()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
begin
  delete from public.support_messages where user_id is null and created_at < now() - interval '2 years';
  delete from public.ai_safety_events where created_at < now() - interval '1 year';
end;
$function$;

CREATE OR REPLACE FUNCTION public.refund_ai_generation(p_user uuid, p_feature text, p_period date, p_day date)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_catalog'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.reserve_ai_generation(p_user uuid, p_feature text, p_month_max integer, p_day_max integer, p_global_max integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_catalog'
AS $function$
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
$function$;

-- ── Function grants ────────────────────────────────────────────────────────
revoke all on function public.accept_legal(text) from public, anon, authenticated;
grant execute on function public.accept_legal(text) to authenticated;
revoke all on function public.admin_insights() from public, anon, authenticated;
grant execute on function public.admin_insights() to authenticated;
revoke all on function public.check_auth_rate_limit(text,text,integer,integer,text) from public, anon, authenticated;
grant execute on function public.check_auth_rate_limit(text,text,integer,integer,text) to anon, authenticated;
revoke all on function public.check_user_rate_limit(text,integer,integer) from public, anon, authenticated;
grant execute on function public.check_user_rate_limit(text,integer,integer) to authenticated;
revoke all on function public.claim_referral(text) from public, anon, authenticated;
grant execute on function public.claim_referral(text) to authenticated;
revoke all on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
revoke all on function public.enforce_break_limit() from public, anon, authenticated;
revoke all on function public.guard_school_application_pro_fields() from public, anon, authenticated;
grant execute on function public.guard_school_application_pro_fields() to anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.has_pro_access() from public, anon, authenticated;
grant execute on function public.has_pro_access() to authenticated;
revoke all on function public.log_ai_safety_event(text,text) from public, anon, authenticated;
grant execute on function public.log_ai_safety_event(text,text) to authenticated;
revoke all on function public.mark_billing_enforced() from public, anon, authenticated;
revoke all on function public.public_stats() from public, anon, authenticated;
grant execute on function public.public_stats() to anon, authenticated;
revoke all on function public.purge_expired_data() from public, anon, authenticated;
revoke all on function public.refund_ai_generation(uuid,text,date,date) from public, anon, authenticated;
revoke all on function public.reserve_ai_generation(uuid,text,integer,integer,integer) from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

-- ── Policies ───────────────────────────────────────────────────────────────
create policy "Users read own AI usage" on public.ai_usage as permissive for select to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy digest_prefs_insert_own on public.digest_prefs as permissive for insert to authenticated with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy digest_prefs_select_own on public.digest_prefs as permissive for select to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy digest_prefs_update_own on public.digest_prefs as permissive for update to authenticated using ((user_id = ( SELECT auth.uid() AS uid))) with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy digest_sends_select_own on public.digest_sends as permissive for select to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "Users can manage their own experiences" on public.experiences as permissive for all to public using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "Users can manage their own fee waivers" on public.fee_waivers as permissive for all to public using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy fee_waivers_insert_requires_pro on public.fee_waivers as restrictive for insert to authenticated with check (( SELECT public.has_pro_access() AS has_pro_access));
create policy fee_waivers_update_requires_pro on public.fee_waivers as restrictive for update to authenticated using (( SELECT public.has_pro_access() AS has_pro_access)) with check (( SELECT public.has_pro_access() AS has_pro_access));
create policy feedback_insert_own on public.feedback as permissive for insert to authenticated with check ((user_id = auth.uid()));
create policy finding_dismissals_delete_own on public.finding_dismissals as permissive for delete to authenticated using ((user_id = auth.uid()));
create policy finding_dismissals_insert_own on public.finding_dismissals as permissive for insert to authenticated with check ((user_id = auth.uid()));
create policy finding_dismissals_select_own on public.finding_dismissals as permissive for select to authenticated using ((user_id = auth.uid()));
create policy finding_dismissals_update_own on public.finding_dismissals as permissive for update to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
create policy "Users manage own gap year" on public.gap_year_data as permissive for all to public using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy gap_year_data_insert_requires_pro on public.gap_year_data as restrictive for insert to authenticated with check (( SELECT public.has_pro_access() AS has_pro_access));
create policy gap_year_data_update_requires_pro on public.gap_year_data as restrictive for update to authenticated using (( SELECT public.has_pro_access() AS has_pro_access)) with check (( SELECT public.has_pro_access() AS has_pro_access));
create policy interviews_delete_own on public.interviews as permissive for delete to public using ((auth.uid() = user_id));
create policy interviews_insert_own on public.interviews as permissive for insert to public with check ((auth.uid() = user_id));
create policy interviews_insert_requires_pro on public.interviews as restrictive for insert to authenticated with check (( SELECT public.has_pro_access() AS has_pro_access));
create policy interviews_select_own on public.interviews as permissive for select to public using ((auth.uid() = user_id));
create policy interviews_update_own on public.interviews as permissive for update to public using ((auth.uid() = user_id));
create policy interviews_update_requires_pro on public.interviews as restrictive for update to authenticated using (( SELECT public.has_pro_access() AS has_pro_access)) with check (( SELECT public.has_pro_access() AS has_pro_access));
create policy notification_log_select_own on public.notification_log as permissive for select to authenticated using ((user_id = auth.uid()));
create policy notification_prefs_insert_own on public.notification_prefs as permissive for insert to authenticated with check ((user_id = auth.uid()));
create policy notification_prefs_select_own on public.notification_prefs as permissive for select to authenticated using ((user_id = auth.uid()));
create policy notification_prefs_update_own on public.notification_prefs as permissive for update to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
create policy page_visits_insert_any on public.page_visits as permissive for insert to public with check (((user_id IS NULL) OR (user_id = auth.uid())));
create policy "Users manage own postbacc courses" on public.postbacc_courses as permissive for all to public using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "Users manage own postbacc profile" on public.postbacc_profile as permissive for all to public using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "Users can delete own profile" on public.profiles as permissive for delete to public using ((auth.uid() = id));
create policy "Users can insert own profile" on public.profiles as permissive for insert to public with check ((auth.uid() = id));
create policy "Users can update own profile" on public.profiles as permissive for update to public using ((auth.uid() = id));
create policy "Users can view own profile" on public.profiles as permissive for select to public using ((auth.uid() = id));
create policy recommendations_delete_own on public.recommendations as permissive for delete to public using ((auth.uid() = user_id));
create policy recommendations_insert_own on public.recommendations as permissive for insert to public with check ((auth.uid() = user_id));
create policy recommendations_insert_requires_pro on public.recommendations as restrictive for insert to authenticated with check (( SELECT public.has_pro_access() AS has_pro_access));
create policy recommendations_select_own on public.recommendations as permissive for select to public using ((auth.uid() = user_id));
create policy recommendations_update_own on public.recommendations as permissive for update to public using ((auth.uid() = user_id));
create policy recommendations_update_requires_pro on public.recommendations as restrictive for update to authenticated using (( SELECT public.has_pro_access() AS has_pro_access)) with check (( SELECT public.has_pro_access() AS has_pro_access));
create policy referrals_select_own on public.referrals as permissive for select to public using ((auth.uid() = referrer_id));
create policy school_applications_delete_own on public.school_applications as permissive for delete to public using ((auth.uid() = user_id));
create policy school_applications_insert_own on public.school_applications as permissive for insert to public with check ((auth.uid() = user_id));
create policy school_applications_select_own on public.school_applications as permissive for select to public using ((auth.uid() = user_id));
create policy school_applications_update_own on public.school_applications as permissive for update to public using ((auth.uid() = user_id));
create policy "Signed-in users can submit a story" on public.story_submissions as permissive for insert to authenticated with check (true);
create policy "Users read own subscription" on public.subscriptions as permissive for select to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy tour_progress_delete_own on public.tour_progress as permissive for delete to authenticated using ((user_id = auth.uid()));
create policy tour_progress_insert_own on public.tour_progress as permissive for insert to authenticated with check ((user_id = auth.uid()));
create policy tour_progress_select_own on public.tour_progress as permissive for select to authenticated using ((user_id = auth.uid()));
create policy tour_progress_update_own on public.tour_progress as permissive for update to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
create policy user_breaks_delete_own on public.user_breaks as permissive for delete to authenticated using ((user_id = auth.uid()));
create policy user_breaks_insert_own on public.user_breaks as permissive for insert to authenticated with check ((user_id = auth.uid()));
create policy user_breaks_select_own on public.user_breaks as permissive for select to authenticated using ((user_id = auth.uid()));
create policy user_breaks_update_own on public.user_breaks as permissive for update to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
create policy "Users can view own rate limits" on public.user_rate_limits as permissive for select to public using ((auth.uid() = user_id));
create policy waitlist_updates_delete_own on public.waitlist_updates as permissive for delete to public using ((auth.uid() = user_id));
create policy waitlist_updates_insert_own on public.waitlist_updates as permissive for insert to public with check (((auth.uid() = user_id) AND (EXISTS ( SELECT 1 FROM public.interviews i WHERE ((i.id = waitlist_updates.interview_id) AND (i.user_id = auth.uid()))))));
create policy waitlist_updates_insert_requires_pro on public.waitlist_updates as restrictive for insert to authenticated with check (( SELECT public.has_pro_access() AS has_pro_access));
create policy waitlist_updates_select_own on public.waitlist_updates as permissive for select to public using ((auth.uid() = user_id));
create policy waitlist_updates_update_own on public.waitlist_updates as permissive for update to public using ((auth.uid() = user_id)) with check (((auth.uid() = user_id) AND (EXISTS ( SELECT 1 FROM public.interviews i WHERE ((i.id = waitlist_updates.interview_id) AND (i.user_id = auth.uid()))))));
create policy waitlist_updates_update_requires_pro on public.waitlist_updates as restrictive for update to authenticated using (( SELECT public.has_pro_access() AS has_pro_access)) with check (( SELECT public.has_pro_access() AS has_pro_access));

-- ── Triggers ───────────────────────────────────────────────────────────────
CREATE TRIGGER school_applications_pro_fields BEFORE INSERT OR UPDATE ON public.school_applications FOR EACH ROW EXECUTE FUNCTION public.guard_school_application_pro_fields();
CREATE TRIGGER user_breaks_limit BEFORE INSERT ON public.user_breaks FOR EACH ROW EXECUTE FUNCTION public.enforce_break_limit();
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ── Table grants (as live) ─────────────────────────────────────────────────
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant select on public.ai_usage, public.digest_prefs, public.digest_sends, public.subscriptions to authenticated;
grant all on public.auth_rate_limits, public.experiences, public.fee_waivers, public.gap_year_data, public.interviews, public.page_visits, public.postbacc_courses, public.postbacc_profile, public.recommendations, public.referrals, public.school_applications, public.story_submissions, public.user_rate_limits, public.waitlist_updates to anon, authenticated;
grant all on public.feedback, public.finding_dismissals, public.notification_prefs, public.tour_progress, public.user_breaks to authenticated;
grant select, truncate, references, trigger on public.notification_log to authenticated;
grant select, insert, delete, truncate, references, trigger on public.profiles to anon, authenticated;
grant update (amcas_target_date, archetype_data, archetype_generated_at, archetype_id, committee_letter_notes, committee_letter_required, committee_letter_status, created_at, digest_opt_out, full_name, graduation_year, id, intended_specialty, last_recap_month, onboarding_complete, referral_code, theme, undergraduate_school, updated_at) on public.profiles to authenticated;
grant insert (enabled, ignored_count, send_day, send_hour, sunset_at, timezone, unsubscribed_at, updated_at, user_id) on public.digest_prefs to authenticated;
grant update (enabled, ignored_count, send_day, send_hour, sunset_at, timezone, unsubscribed_at, updated_at) on public.digest_prefs to authenticated;
grant usage, select on public.page_visits_id_seq to anon, authenticated;
