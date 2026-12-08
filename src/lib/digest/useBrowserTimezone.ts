"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};
const read = () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";

/** This browser's IANA time zone. Empty during server rendering. */
export function useBrowserTimezone(): string {
  return useSyncExternalStore(noop, read, () => "");
}
