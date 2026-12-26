-- Restore verification for ClinicLog MD (see RESTORE_DRILL.md).
-- Read only. Run in the SQL editor of the RESTORED project, then of
-- production, and compare the two outputs. Every row should match, except row
-- counts that changed since the backup was taken.

-- 1. Row counts per table (counts only, no data).
select 'rows' as check, t.table_schema || '.' || t.table_name as item,
       (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I', t.table_schema, t.table_name), false, true, '')))[1]::text as value
from information_schema.tables t
where t.table_schema in ('public', 'private') and t.table_type = 'BASE TABLE'

union all
-- 2. RLS must be on for every table. Any "off" here is a failed restore.
select 'rls', n.nspname || '.' || c.relname, case when c.relrowsecurity then 'on' else 'OFF' end
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'private') and c.relkind = 'r'

union all
-- 3. Policy count per table.
select 'policies', schemaname || '.' || tablename, count(*)::text
from pg_policies where schemaname in ('public', 'private') group by schemaname, tablename

union all
-- 4. Who can run each SECURITY DEFINER function.
select 'definer_grants', p.proname,
       concat_ws(',',
         case when has_function_privilege('anon', p.oid, 'execute') then 'anon' end,
         case when has_function_privilege('authenticated', p.oid, 'execute') then 'authenticated' end)
from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef

union all
-- 5. Triggers (the signup trigger on auth.users matters most).
select 'trigger', event_object_schema || '.' || event_object_table || ':' || trigger_name, action_timing || ' ' || event_manipulation
from information_schema.triggers where event_object_schema in ('public', 'auth')

union all
-- 6. Scheduled jobs. pg_cron jobs are NOT always carried over by a restore.
select 'cron', jobname, schedule from cron.job

union all
-- 7. App config keys (names only; values stay private).
select 'app_config', key, 'present' from private.app_config

order by 1, 2;
