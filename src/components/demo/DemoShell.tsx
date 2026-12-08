"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "@/components/brand/Logo";
import DisabledAction, { DEMO_REASONS } from "./DisabledAction";
import DemoTrack, { trackDemoSignup } from "./DemoTrack";
import { DEMO_STUDENT } from "@/lib/demo/fixtures";

const SECTIONS = [
  { href: "/demo", label: "Overview" },
  { href: "/demo/experiences", label: "Experiences" },
  { href: "/demo/path", label: "Your path" },
  { href: "/demo/tracker", label: "Tracker" },
  { href: "/demo/schools", label: "Schools" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/demo") return pathname === "/demo" || pathname === "/demo/new";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Frame for sample mode. Not AppShell: no account, no AI button, no links
 * into the signed-in app. The banner is sticky and in the page flow, so it
 * never covers a control.
 */
export default function DemoShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/demo";
  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--background)", color: "var(--text)" }}>
      <DemoTrack />
      <div className="demo-banner" role="region" aria-label="Sample mode">
        <div className="flex items-center justify-between gap-3 flex-wrap" style={{ maxWidth: 1120, margin: "0 auto", padding: "6px var(--sp-3)" }}>
          <p className="text-sm font-semibold">You are viewing sample data</p>
          <div className="flex items-center gap-3">
            <Link href="/auth/login" className="text-sm inline-flex items-center" style={{ minHeight: 44, textDecoration: "underline" }}>
              Sign in
            </Link>
            <Link href="/auth/signup" className="demo-banner-cta text-sm" onClick={trackDemoSignup}>
              Create account
            </Link>
          </div>
        </div>
      </div>

      <header style={{ borderBottom: "1px solid var(--border)" }}>
        <div className="flex items-center justify-between gap-3 flex-wrap" style={{ maxWidth: 1120, margin: "0 auto", padding: "var(--sp-15) var(--sp-3) 0" }}>
          <Link href="/" className="inline-flex items-center gap-3 font-semibold" style={{ color: "var(--text)", textDecoration: "none", minHeight: 44 }}>
            <Logo size={24} />
            ClinicLog MD
          </Link>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm" style={{ color: "var(--text-muted)" }}>
              {DEMO_STUDENT.label} <span className="badge">Sample</span>
            </span>
            <DisabledAction label="Settings" reason={DEMO_REASONS.settings} />
            <DisabledAction label="Billing" reason={DEMO_REASONS.billing} />
          </div>
        </div>
        <nav aria-label="Sample sections" className="demo-nav" style={{ maxWidth: 1120, margin: "0 auto", padding: "0 var(--sp-3)", overflowX: "auto" }}>
          <ul className="flex gap-5 text-sm" style={{ whiteSpace: "nowrap" }}>
            {SECTIONS.map((s) => {
              const active = isActive(pathname, s.href);
              return (
                <li key={s.href}>
                  <Link
                    href={s.href}
                    aria-current={active ? "page" : undefined}
                    className="inline-flex items-center"
                    style={{ minHeight: 44, color: active ? "var(--text)" : "var(--text-muted)", borderBottom: "2px solid transparent", textDecoration: "none", fontWeight: active ? 600 : 400 }}
                  >
                    {s.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

      <div className="w-full flex-1" style={{ maxWidth: 1120, margin: "0 auto" }}>{children}</div>

      <footer style={{ borderTop: "1px solid var(--border)" }}>
        <div className="text-xs" style={{ maxWidth: 1120, margin: "0 auto", padding: "var(--sp-3)", color: "var(--text-muted)" }}>
          Sample data for a fictional student. Names, organizations and hours are invented. Entries you add stay in
          this tab and disappear when you refresh.{" "}
          <Link href="/privacy" style={{ color: "var(--text-muted)" }}>Privacy</Link>
        </div>
      </footer>
    </div>
  );
}
