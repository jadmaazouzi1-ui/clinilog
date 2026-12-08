-- Removes the digest schedule and send ledger. Opt-outs are still recorded
-- in profiles.digest_opt_out, which this migration never changed.
begin;
drop table if exists public.digest_sends;
drop table if exists public.digest_prefs;
commit;
