-- Open sign-up to any email address. Removes the @wfu.edu restriction added
-- in 20261028030000_wfu_only_signup.sql: two triggers on auth.users and the
-- function they call. Nothing else referenced the domain (no constraint,
-- policy, allowlist table or auth hook).
--
-- Touches no rows. Existing accounts, sign-ins and data are unchanged; the
-- other auth.users trigger (on_auth_user_created, which creates the profile
-- and records the accepted Terms version) is left alone.
--
-- Undo: supabase/rollback/20261206180000_open_signup_down.sql

drop trigger if exists enforce_wfu_email_insert on auth.users;
drop trigger if exists enforce_wfu_email_update on auth.users;
drop function if exists public.enforce_wfu_email();
