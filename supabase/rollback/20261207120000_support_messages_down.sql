-- Removes the contact form table and every message in it. Export first if
-- you need to keep them.
begin;
drop table if exists public.support_messages;
commit;
