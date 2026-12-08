"use client";

import { useMemo, useState } from "react";
import { DAY_NAMES, hourLabel } from "@/lib/digest/time";
import { useBrowserTimezone } from "@/lib/digest/useBrowserTimezone";

export interface DigestPrefsValue {
  enabled: boolean;
  send_day: number;
  send_hour: number;
  timezone: string;
  /** Set when it paused itself after 4 digests with no app activity. */
  paused: boolean;
}

function zones(current: string): string[] {
  let list: string[] = [];
  try {
    list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  } catch {
    list = [];
  }
  if (!list.includes(current)) list = [current, ...list];
  return list;
}

/** Weekly summary: on or off, day, time and time zone. Default Sunday 6 PM. */
export default function DigestSettings({ initial, hasRow }: { initial: DigestPrefsValue; hasRow: boolean }) {
  const [v, setV] = useState(initial);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const options = useMemo(() => zones(v.timezone), [v.timezone]);

  // No saved row yet: offer this browser's time zone if it differs.
  const browserTz = useBrowserTimezone();
  const suggested = !hasRow && browserTz && browserTz !== v.timezone ? browserTz : null;

  async function save(next: DigestPrefsValue) {
    setV(next);
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch("/api/digest-prefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next.enabled, send_day: next.send_day, send_hour: next.send_hour, timezone: next.timezone }),
      });
      setStatus(res.ok ? "Saved." : "That did not save. Please try again.");
      if (res.ok && next.enabled) setV((x) => ({ ...x, paused: false }));
    } catch {
      setStatus("That did not save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const fieldStyle = { width: "auto", minHeight: 44 } as const;
  return (
    <div style={{ marginBottom: "var(--sp-3)" }} id="digest">
      <h3 className="text-base" style={{ marginBottom: "var(--sp-1)" }}>Weekly summary</h3>
      {v.paused && (
        <p className="text-sm" style={{ color: "var(--text-muted)", marginBottom: "var(--sp-1)" }}>
          Paused because you had not used ClinicLog MD for about a month. Turn it on to get it again.
        </p>
      )}
      <label className="flex items-start gap-3 text-sm" style={{ color: "var(--text)", cursor: "pointer" }}>
        <input type="checkbox" checked={v.enabled && !v.paused} disabled={saving} onChange={(e) => save({ ...v, enabled: e.target.checked, paused: false })} style={{ marginTop: 3 }} />
        <span>
          Email me a weekly summary
          <span className="block text-xs" style={{ color: "var(--text-muted)", marginTop: 2 }}>
            Hours and entries this week, progress against common benchmarks and one suggested next step. Counts only, never
            your descriptions. Every email has a one-click unsubscribe link.
          </span>
        </span>
      </label>

      <div className="flex flex-wrap items-end gap-3" style={{ marginTop: "var(--sp-2)" }}>
        <div>
          <label htmlFor="digest-day" className="label">Day</label>
          <select id="digest-day" className="field" style={fieldStyle} value={v.send_day} disabled={saving || !v.enabled} onChange={(e) => save({ ...v, send_day: Number(e.target.value) })}>
            {DAY_NAMES.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="digest-hour" className="label">Time</label>
          <select id="digest-hour" className="field" style={fieldStyle} value={v.send_hour} disabled={saving || !v.enabled} onChange={(e) => save({ ...v, send_hour: Number(e.target.value) })}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="digest-tz" className="label">Time zone</label>
          <select id="digest-tz" className="field" style={{ ...fieldStyle, maxWidth: "100%" }} value={v.timezone} disabled={saving || !v.enabled} onChange={(e) => save({ ...v, timezone: e.target.value })}>
            {options.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
          </select>
        </div>
      </div>
      {suggested && suggested !== v.timezone && v.enabled && (
        <p className="text-sm" style={{ marginTop: "var(--sp-1)" }}>
          This device is set to {suggested.replace(/_/g, " ")}.{" "}
          <button type="button" className="btn btn-sm btn-secondary" disabled={saving} onClick={() => save({ ...v, timezone: suggested })}>
            Use this time zone
          </button>
        </p>
      )}
      <p className="text-xs" role="status" style={{ color: "var(--text-muted)", marginTop: 4, minHeight: "1em" }}>{status}</p>
    </div>
  );
}
