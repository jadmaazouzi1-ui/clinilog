-- Adds the start of the current billing period to subscriptions.
--
-- The past_due grace period is counted from the failed renewal, which is the
-- start of the current period. Stripe moves the period forward when it bills
-- the renewal, so the period end is a whole interval away by the time a
-- payment fails and cannot be used for this.
--
-- Nullable, no default, no backfill: existing rows keep working (the app falls
-- back to the period end) and the next webhook for each subscription fills it.
alter table public.subscriptions add column if not exists current_period_start timestamptz;
