-- Removes current_period_start. The app falls back to the period end.
alter table public.subscriptions drop column if exists current_period_start;
