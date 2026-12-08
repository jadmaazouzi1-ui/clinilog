import { test, expect } from "@playwright/test";
import { ContactSchema, buildConfirmationEmail, buildSupportEmail, topicFromParam, MESSAGE_MAX } from "../../src/lib/contact";
import { supportMailto, SUPPORT_EMAIL, SUPPORT_NAME } from "../../src/lib/config/contact";
import { senderFrom, senderReplyTo, siteDomain } from "../../src/lib/email/sender";

const ok = { email: "Student@Example.com ", topic: "bug", message: "The PDF button does nothing." };

test("valid message is accepted and the email normalized", () => {
  const r = ContactSchema.safeParse(ok);
  expect(r.success).toBe(true);
  if (r.success) {
    expect(r.data.email).toBe("student@example.com");
    expect(r.data.name).toBe("");
    expect(r.data.website).toBe("");
  }
});

test("invalid email, topic, empty and long messages are refused", () => {
  expect(ContactSchema.safeParse({ ...ok, email: "not-an-email" }).success).toBe(false);
  expect(ContactSchema.safeParse({ ...ok, topic: "sales" }).success).toBe(false);
  expect(ContactSchema.safeParse({ ...ok, message: "   " }).success).toBe(false);
  expect(ContactSchema.safeParse({ ...ok, message: "x".repeat(MESSAGE_MAX + 1) }).success).toBe(false);
  expect(ContactSchema.safeParse({ ...ok, message: "x".repeat(MESSAGE_MAX) }).success).toBe(true);
  expect(ContactSchema.safeParse({ ...ok, name: "n".repeat(101) }).success).toBe(false);
});

test("topic from the URL only accepts offered topics", () => {
  expect(topicFromParam("data")).toBe("data");
  expect(topicFromParam(["account"])).toBe("account");
  expect(topicFromParam("<script>")).toBeNull();
  expect(topicFromParam(undefined)).toBeNull();
});

test("support address defaults to the Gmail mailbox", () => {
  expect(SUPPORT_EMAIL).toBe(process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "cliniclogmd@gmail.com");
  expect(SUPPORT_NAME).toBe("ClinicLog MD Support");
  expect(supportMailto()).toBe(`mailto:${SUPPORT_EMAIL}`);
  expect(supportMailto({ subject: "Privacy request" })).toBe(`mailto:${SUPPORT_EMAIL}?subject=Privacy%20request`);
});

test("sender comes from env with no hardcoded domain", () => {
  expect(siteDomain("https://www.cliniclogmd.com")).toBe("cliniclogmd.com");
  expect(senderFrom({ NEXT_PUBLIC_SITE_URL: "https://www.example.org" })).toBe("ClinicLog MD <noreply@example.org>");
  expect(senderFrom({ EMAIL_FROM: "X <a@b.co>" })).toBe("X <a@b.co>");
  expect(senderReplyTo({})).toBe(SUPPORT_EMAIL);
  expect(senderReplyTo({ EMAIL_REPLY_TO: "support@example.org" })).toBe("support@example.org");
});

test("support email escapes the message; confirmation never repeats it", () => {
  const msg = "<img src=x onerror=alert(1)> help";
  const s = buildSupportEmail({ id: "0a1b2c3d-0000-0000-0000-000000000000", name: null, email: "a@example.com", topic: "data", message: msg, signedIn: false });
  expect(s.html).not.toContain("<img src=x");
  expect(s.html).toContain("&lt;img");
  expect(s.subject).toBe("Contact form: Data or privacy request [0A1B2C3D]");
  const c = buildConfirmationEmail({ id: "0a1b2c3d-0000-0000-0000-000000000000", topic: "data", siteUrl: "https://www.cliniclogmd.com" });
  expect(c.html).not.toContain("help");
  expect(c.text).not.toContain("help");
  expect(c.text).toContain("2 business days");
  for (const t of [s.html, s.text, c.html, c.text]) expect(t).not.toContain(String.fromCharCode(0x2014));
});
