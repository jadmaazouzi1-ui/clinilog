#!/usr/bin/env bash
# Rerunnable security check for ClinicLog MD. Prints PASS or FAIL per step and
# a summary. Read-only: it never writes to the live database.
#
#   bash scripts/security-check.sh                         # local build
#   BASE_URL=https://www.cliniclogmd.com bash scripts/security-check.sh
#
# Two-account RLS tests also need .env.test.local (see .env.test.local.example).
set -u
cd "$(dirname "$0")/.."
BASE="${BASE_URL:-}"
pass=0; fail=0; results=()
step() { # name, command...
  local name="$1"; shift
  if "$@" >/tmp/cliniclog-sec-step.log 2>&1; then results+=("PASS  $name"); pass=$((pass+1))
  else results+=("FAIL  $name (see output above)"); fail=$((fail+1)); cat /tmp/cliniclog-sec-step.log | tail -25; fi
}

step "npm audit: no high or critical" npm audit --audit-level=high
step "lockfile installs cleanly on Linux deploy hosts" node -e "const l=require('./package-lock.json');const bad=Object.entries(l.packages).filter(([k,v])=>k&&!v.version&&!v.link).map(([k])=>k);if(bad.length){console.error('no version:',bad.join(', '));process.exit(1)}"
step "no .env file tracked by git" bash -c '! git ls-files | grep -E "(^|/)\.env($|\.)" | grep -v "\.example$"'
step "no service role key referenced in client code" bash -c '! grep -rl "SUPABASE_SERVICE_ROLE_KEY" src | xargs grep -l "\"use client\"" 2>/dev/null | grep .'
step "no NEXT_PUBLIC secret names" bash -c '! grep -rhoE "NEXT_PUBLIC_[A-Z_]*(SECRET|SERVICE|KEY_PRIVATE|RESEND|GEMINI)[A-Z_]*" src | grep .'
step "typecheck" npx tsc --noEmit
if [ -z "$BASE" ]; then step "production build" npm run build; fi
step "security test suite" npx playwright test -c playwright.security.config.ts
if [ -n "$BASE" ]; then
  step "health endpoint answers 200 with database ok" bash -c "curl -fsS '$BASE/api/health' | grep -q '\"database\":\"ok\"'"
fi

echo
echo "Security check $(date '+%Y-%m-%d %H:%M') against ${BASE:-local build}"
printf '%s\n' "${results[@]}"
echo "$pass passed, $fail failed"
echo
echo "Also check by hand each release:"
echo "  - Supabase dashboard > Advisors > Security: only the findings listed in LAUNCH_READINESS.md as intended"
echo "  - Supabase Auth > URL Configuration: Site URL and redirect URLs as in LAUNCH_READINESS.md"
[ "$fail" -eq 0 ]
