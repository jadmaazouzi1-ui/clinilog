import { defineConfig } from "@playwright/test";

// Database tests on an in-memory Postgres (PGlite) built from
// supabase/baseline/live_schema.sql plus pending migrations. No browser, no
// server, no network:  npm run test:db
export default defineConfig({
  testDir: "./tests/db",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
});
