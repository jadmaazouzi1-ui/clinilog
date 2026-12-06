"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const KEY = "cliniclog-install-dismissed";

function dismissedBefore() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return true;
  }
}
function rememberDismissed() {
  try {
    localStorage.setItem(KEY, "1");
  } catch {}
}

/**
 * One small, dismissible card offering to add ClinicLog MD to the home screen.
 * Android and desktop Chrome: uses the browser's own install prompt. iPhone
 * and iPad Safari, which have no prompt: explains Share, then Add to Home
 * Screen. Shown once, only on Overview (never over a form), and never when
 * already installed.
 */
export default function InstallPrompt() {
  const [mode, setMode] = useState<"none" | "prompt" | "ios">("none");
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || dismissedBefore()) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setMode("prompt");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);

    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    // Shown after first paint, so the card never delays the page.
    const timer = ios && safari ? window.setTimeout(() => setMode("ios"), 0) : undefined;

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.clearTimeout(timer);
    };
  }, []);

  if (mode === "none" || pathname !== "/dashboard") return null;

  const close = () => {
    rememberDismissed();
    setMode("none");
  };

  return (
    <aside className="install-card no-print" aria-label="Add to home screen">
      {mode === "prompt" ? (
        <>
          <p className="text-sm" style={{ color: "var(--text)" }}>Add ClinicLog MD to your home screen to open it like an app.</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={async () => {
                if (!deferred) return;
                await deferred.prompt();
                await deferred.userChoice.catch(() => null);
                close();
              }}
            >
              Install
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={close}>Not now</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm" style={{ color: "var(--text)" }}>
            To add ClinicLog MD to your home screen, tap Share, then Add to Home Screen.
          </p>
          <button type="button" className="btn btn-sm btn-ghost" onClick={close}>Got it</button>
        </>
      )}
    </aside>
  );
}
