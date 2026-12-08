// Netlify Scheduled Function: every hour, ask the app to send the weekly
// digests that are due in this hour. The app route does the work; this only
// triggers it, with CRON_SECRET, so the route stays closed to everyone else.
// Netlify sets URL to the site's main address.

export default async () => {
  const base = process.env.URL ?? "https://www.cliniclogmd.com";
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[digest-hourly] CRON_SECRET is not set");
    return new Response("not configured", { status: 503 });
  }
  const res = await fetch(`${base}/api/cron/weekly-digest`, { headers: { Authorization: `Bearer ${secret}` } });
  const body = await res.text();
  // Counts only: the route never returns addresses.
  console.log(`[digest-hourly] ${res.status} ${body.slice(0, 300)}`);
  return new Response(null, { status: res.ok ? 200 : 500 });
};

export const config = { schedule: "@hourly" };
