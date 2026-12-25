import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { SUPABASE_URL, ANON_KEY } from "./env";
import { purgeUserStorage } from "../../src/lib/storage/purge";

// End-to-end account deletion against your own Supabase project. It creates a
// throwaway account, gives it rows in every kind of table and a file in a
// temporary private bucket, deletes the account the way the app does, and
// asserts nothing is left. It touches only the rows and bucket it creates.
//
// Needs SUPABASE_SERVICE_ROLE_KEY (in .env.local or the environment). Skipped
// without it, so it never runs by accident.
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

const USER_TABLES = [
  "experiences", "feedback", "digest_prefs", "notification_prefs", "tour_progress", "finding_dismissals",
  "ai_usage", "page_visits", "school_applications", "subscriptions", "support_messages",
] as const;

test("deleting an account removes its storage objects and rows", async () => {
  test.skip(!SERVICE_KEY || !SUPABASE_URL || !ANON_KEY, "Set SUPABASE_SERVICE_ROLE_KEY to run the deletion test");
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const tag = randomBytes(6).toString("hex");
  const email = `deletion-test-${tag}@example.com`;
  const password = randomBytes(18).toString("base64url");
  const bucket = `deletion-test-${tag}`;

  const { data: created, error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  expect(createError).toBeNull();
  const uid = created.user!.id;

  try {
    // Rows written as the user, through RLS, like the app does.
    const user = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    const { error: signInError } = await user.auth.signInWithPassword({ email, password });
    expect(signInError).toBeNull();
    expect((await user.from("experiences").insert({ user_id: uid, title: "Deletion test", organization: "Test clinic", type: "clinical_work", hours: 1, start_date: "2026-01-01" })).error).toBeNull();
    expect((await user.from("feedback").insert({ user_id: uid, kind: "idea", message: "deletion test" })).error).toBeNull();

    // Rows only the server writes.
    await admin.from("digest_prefs").upsert({ user_id: uid, enabled: true });
    await admin.from("page_visits").insert({ user_id: uid, path: "/dashboard" });
    await admin.from("support_messages").insert({ user_id: uid, email, topic: "other", message: "signed in" });
    await admin.from("support_messages").insert({ user_id: null, email, topic: "other", message: "signed out, same address" });

    // An upload under the user's folder in a private bucket.
    expect((await admin.storage.createBucket(bucket, { public: false })).error).toBeNull();
    const up = await admin.storage.from(bucket).upload(`${uid}/imports/hours.csv`, new Blob(["title,hours\nTest,1\n"], { type: "text/csv" }));
    expect(up.error).toBeNull();

    // Delete the way POST /api/account/delete does: storage, then the RPC.
    expect(await purgeUserStorage(admin, uid)).toBeGreaterThanOrEqual(1);
    expect((await user.rpc("delete_my_account")).error).toBeNull();

    // Nothing left.
    const { data: gone } = await admin.auth.admin.getUserById(uid);
    expect(gone.user ?? null).toBeNull();
    for (const table of USER_TABLES) {
      const { count, error } = await admin.from(table).select("*", { count: "exact", head: true }).eq("user_id", uid);
      expect(error, table).toBeNull();
      expect(count, table).toBe(0);
    }
    const { count: byEmail } = await admin.from("support_messages").select("*", { count: "exact", head: true }).eq("email", email);
    expect(byEmail).toBe(0);
    const { data: files } = await admin.storage.from(bucket).list(uid);
    expect(files ?? []).toHaveLength(0);
  } finally {
    await admin.storage.emptyBucket(bucket).catch(() => {});
    await admin.storage.deleteBucket(bucket).catch(() => {});
    await admin.auth.admin.deleteUser(uid).catch(() => {});
  }
});

test("no storage bucket in the project is public", async () => {
  test.skip(!SERVICE_KEY || !SUPABASE_URL, "Set SUPABASE_SERVICE_ROLE_KEY to check live buckets");
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const { data, error } = await admin.storage.listBuckets();
  expect(error).toBeNull();
  expect((data ?? []).filter((b) => b.public && !b.id.startsWith("deletion-test-")).map((b) => b.id)).toEqual([]);
});
