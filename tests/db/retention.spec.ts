import { test, expect } from "@playwright/test";
import { createDb, addUser, type Db } from "./harness";

// Data lifecycle (security run 4). purge_expired_data() must delete exactly
// what the Privacy Policy promises, and nothing a user still owns.
let db: Db;
const U = "aaaaaaaa-0000-4000-8000-0000000000aa";
const count = async (sql: string) => Number(((await db.query<{ n: number }>(`select count(*)::int as n from ${sql}`)).rows[0]).n);

test.beforeAll(async () => {
  db = await createDb();
  await addUser(db, U, "keep@example.test");
  await db.exec(`
    insert into public.support_messages (user_id, email, topic, message, created_at) values
      (null, 'old@example.test', 'bug', 'old signed out', now() - interval '2 years 1 day'),
      (null, 'new@example.test', 'bug', 'recent signed out', now() - interval '1 year'),
      ('${U}', 'keep@example.test', 'bug', 'old but signed in', now() - interval '3 years');
    insert into public.ai_safety_events (feature, event_type, created_at) values
      ('advisor', 'crisis_note', now() - interval '1 year 1 day'),
      ('advisor', 'crisis_note', now() - interval '11 months');
    insert into public.auth_rate_limits (key, action, count, reset_at) values
      ('email:old@example.test', 'login_email', 3, now() - interval '2 days'),
      ('ip:1.2.3.4', 'login', 1, now() + interval '30 minutes');
    insert into public.user_rate_limits (user_id, action, count, reset_at) values
      ('${U}', 'advisor', 2, now() - interval '3 days');
    insert into public.processed_stripe_events (id, type, processed_at) values
      ('evt_old', 'invoice.paid', now() - interval '91 days'),
      ('evt_new', 'invoice.paid', now() - interval '10 days');
    insert into public.experiences (user_id, title, organization, type, start_date, hours, description)
      values ('${U}', 'Old entry', 'Org', 'volunteer', '2019-01-01', 5, 'kept forever');
  `);
  await db.query(`select public.purge_expired_data()`);
});

test("signed-out support messages go after 2 years; signed-in ones stay with the account", async () => {
  expect(await count(`public.support_messages where message = 'old signed out'`)).toBe(0);
  expect(await count(`public.support_messages where message = 'recent signed out'`)).toBe(1);
  expect(await count(`public.support_messages where user_id = '${U}'`)).toBe(1);
});

test("AI safety events go after 1 year", async () => {
  expect(await count(`public.ai_safety_events`)).toBe(1);
});

test("expired rate limit counters go; live ones stay", async () => {
  expect(await count(`public.auth_rate_limits where key like 'email:%'`)).toBe(0);
  expect(await count(`public.auth_rate_limits where key = 'ip:1.2.3.4'`)).toBe(1);
  expect(await count(`public.user_rate_limits`)).toBe(0);
});

test("webhook de-duplication rows go after 90 days", async () => {
  expect(await count(`public.processed_stripe_events where id = 'evt_old'`)).toBe(0);
  expect(await count(`public.processed_stripe_events where id = 'evt_new'`)).toBe(1);
});

test("nothing a user logged is touched", async () => {
  expect(await count(`public.experiences where user_id = '${U}'`)).toBe(1);
  expect(await count(`public.profiles where id = '${U}'`)).toBe(1);
});

test("deleting an account removes every row tied to it", async () => {
  await db.query(`delete from auth.users where id = $1`, [U]);
  const r = await db.query<{ t: string }>(`
    select c.conrelid::regclass::text || ':' || c.confdeltype::text as t from pg_constraint c
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.confdeltype <> 'c' order by 1`);
  // Every foreign key to auth.users cascades, except page_visits, which is
  // anonymized (set null: only a path and a time remain), and support_messages,
  // which has no foreign key and is cleared by delete_my_account() by id and email.
  expect(r.rows.map((x) => x.t)).toEqual(["page_visits:n"]);
  expect(await count(`public.experiences where user_id = '${U}'`)).toBe(0);
});
