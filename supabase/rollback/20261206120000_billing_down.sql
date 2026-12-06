-- Undo 20261206120000_billing.sql. This drops billing and AI usage rows;
-- Stripe keeps its own copy of customers and subscriptions.
drop function if exists public.refund_ai_generation(uuid, text, date, date);
drop function if exists public.reserve_ai_generation(uuid, text, integer, integer, integer);
drop table if exists public.processed_stripe_events;
drop table if exists public.ai_global_daily;
drop table if exists public.ai_usage;
drop table if exists public.subscriptions;
