import { test, expect } from "@playwright/test";
import { checkSignupEmail, isDisposableEmail, normalizeEmail } from "../../src/lib/signupEmail";

// Sign-up email rules: any school or provider, valid format, no throwaway inboxes.

test("any real address is accepted, including school addresses", () => {
  for (const e of ["student@gmail.com", "student@outlook.com", "deac@wfu.edu", "a.b+pre@umich.edu", "me@proton.me"]) {
    expect(checkSignupEmail(e), e).toEqual({ ok: true, email: e });
  }
});

test("addresses are trimmed and lowercased", () => {
  expect(normalizeEmail("  Student@Gmail.COM ")).toBe("student@gmail.com");
  expect(checkSignupEmail(" Deac@WFU.edu")).toEqual({ ok: true, email: "deac@wfu.edu" });
});

test("invalid formats are refused with a plain message", () => {
  for (const e of ["", "student", "student@", "@gmail.com", "a b@gmail.com"]) {
    const r = checkSignupEmail(e);
    expect(r.ok, e).toBe(false);
    if (!r.ok) expect(r.error).toBe("Enter a valid email address.");
  }
});

test("disposable domains and their subdomains are refused, lookalikes are not", () => {
  expect(isDisposableEmail("x@mailinator.com")).toBe(true);
  expect(isDisposableEmail("x@inbox.mailinator.com")).toBe(true);
  expect(isDisposableEmail("x@notmailinator.com")).toBe(false);
  const r = checkSignupEmail("X@YopMail.com");
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error).toMatch(/Temporary inbox/);
});
