"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Sample mode analytics: a view per sample page, and a separate event when a
 * visitor clicks through to sign up. Paths only. The page view route stores
 * no account for /demo paths, so nothing personal is recorded.
 */
export const DEMO_SIGNUP_EVENT = "/demo/event/signup-click";

function send(path: string) {
  void fetch("/api/pageview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path }),
    keepalive: true,
  }).catch(() => {});
}

export function trackDemoSignup() {
  send(DEMO_SIGNUP_EVENT);
}

export default function DemoTrack() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    last.current = pathname;
    // Entry ids are sample ids, but keep the path generic anyway.
    send(pathname.startsWith("/demo/experiences/") ? "/demo/experiences/entry" : pathname);
  }, [pathname]);
  return null;
}
