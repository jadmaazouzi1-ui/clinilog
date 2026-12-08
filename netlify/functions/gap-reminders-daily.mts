// Netlify Scheduled Function: once a day at 22:00 UTC, run the opt-in gap
// reminders. Users whose weekly digest is on are skipped by the route.

export default async () => {
  const base = process.env.URL ?? "https://www.cliniclogmd.com";
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[gap-reminders-daily] CRON_SECRET is not set");
    return new Response("not configured", { status: 503 });
  }
  const res = await fetch(`${base}/api/cron/gap-reminders`, { headers: { Authorization: `Bearer ${secret}` } });
  console.log(`[gap-reminders-daily] ${res.status} ${(await res.text()).slice(0, 300)}`);
  return new Response(null, { status: res.ok ? 200 : 500 });
};

export const config = { schedule: "0 22 * * *" };
