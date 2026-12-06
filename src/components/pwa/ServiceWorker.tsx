"use client";

import { useEffect } from "react";

/** Registers public/sw.js in production. Development skips it so hot reload
 *  never fights a cached asset. */
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}
