"use client";

import { useBrowserTimezone } from "@/lib/digest/useBrowserTimezone";

/** Hidden field with this browser's time zone, so the weekly summary arrives at 6 PM local time. */
export default function TimezoneField() {
  const tz = useBrowserTimezone();
  return <input type="hidden" name="timezone" value={tz} />;
}
