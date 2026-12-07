-- Rollback for 20261206180000_open_signup.sql: puts the @wfu.edu restriction
-- back exactly as 20261028030000_wfu_only_signup.sql created it. Existing
-- non-WFU accounts keep working (the insert trigger only checks new rows), but
-- they could no longer change their email to another non-WFU address.

begin;

create or replace function public.enforce_wfu_email()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  if new.email is null or lower(new.email) not like '%@wfu.edu' then
    raise exception 'Sign-up is limited to @wfu.edu email addresses'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_wfu_email() from public, anon, authenticated;

drop trigger if exists enforce_wfu_email_insert on auth.users;
create trigger enforce_wfu_email_insert
  before insert on auth.users
  for each row execute function public.enforce_wfu_email();

drop trigger if exists enforce_wfu_email_update on auth.users;
create trigger enforce_wfu_email_update
  before update of email on auth.users
  for each row
  when (new.email is distinct from old.email)
  execute function public.enforce_wfu_email();

commit;
