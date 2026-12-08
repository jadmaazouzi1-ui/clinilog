// Contact form rules: topics, validation and the two emails. Pure, so tests
// can load it; the API route does the I/O.

import { z } from "zod";
import { EMAIL, button, emailShell, esc, para, supportLine } from "./emailBrand";
import { normalizeEmail } from "./signupEmail";

export const CONTACT_TOPICS = [
  { value: "bug", label: "Bug" },
  { value: "account", label: "Account or billing" },
  { value: "data", label: "Data or privacy request" },
  { value: "feedback", label: "Feedback" },
  { value: "other", label: "Other" },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["value"];
export const MESSAGE_MAX = 2000;
export const NAME_MAX = 100;

/** Owner to confirm: shown on the form and in the confirmation email. */
export const RESPONSE_EXPECTATION = "We usually reply within 2 business days.";

export function topicLabel(t: ContactTopic): string {
  return CONTACT_TOPICS.find((x) => x.value === t)?.label ?? "Other";
}

/** A topic from the URL (?topic=data), or null if it is not one we offer. */
export function topicFromParam(raw: string | string[] | undefined): ContactTopic | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return CONTACT_TOPICS.some((t) => t.value === v) ? (v as ContactTopic) : null;
}

const topicValues = CONTACT_TOPICS.map((t) => t.value) as [ContactTopic, ...ContactTopic[]];

export const ContactSchema = z.object({
  name: z.string().trim().max(NAME_MAX, "Keep your name under 100 characters.").optional().default(""),
  email: z.string().trim().max(320).transform(normalizeEmail).pipe(z.email("Enter a valid email address.")),
  topic: z.enum(topicValues, { message: "Choose a topic." }),
  message: z
    .string()
    .trim()
    .min(1, "Write a message.")
    .max(MESSAGE_MAX, `Keep your message under ${MESSAGE_MAX.toLocaleString("en-US")} characters.`),
  /** Honeypot. People never see it; bots fill it in. */
  website: z.string().max(200).optional().default(""),
});

export type ContactInput = z.infer<typeof ContactSchema>;

/** The first validation message, for showing next to the form. */
export function firstError(err: z.ZodError): string {
  return err.issues[0]?.message ?? "Check the form and try again.";
}

/** Short reference shown to the person and in the support email. */
export function shortRef(id: string): string {
  return id.replace(/-/g, "").slice(0, 8).toUpperCase();
}

/** To the support inbox. Reply-To is the person, so a reply goes to them. */
export function buildSupportEmail(m: {
  id: string;
  name: string | null;
  email: string;
  topic: ContactTopic;
  message: string;
  signedIn: boolean;
}): { subject: string; text: string; html: string } {
  const ref = shortRef(m.id);
  const subject = `Contact form: ${topicLabel(m.topic)} [${ref}]`;
  const who = m.name ? `${m.name} <${m.email}>` : m.email;
  const account = m.signedIn ? "Signed in when sending" : "Not signed in";
  const text = [
    `Topic: ${topicLabel(m.topic)}`,
    `From: ${who}`,
    `Account: ${account}`,
    `Reference: ${ref}`,
    "",
    m.message,
    "",
    "Reply to this email to answer. Your reply goes to the address above.",
  ].join("\n");
  const row = (k: string, v: string) =>
    `<tr><td class="cl-muted" style="padding:4px 12px 4px 0;font-size:15px;color:${EMAIL.muted};vertical-align:top">${k}</td><td style="padding:4px 0;font-size:15px;color:${EMAIL.text}">${v}</td></tr>`;
  const html = emailShell({
    eyebrow: "Contact form",
    title: topicLabel(m.topic),
    body: [
      `<table role="presentation" style="border-collapse:collapse;margin-bottom:16px">${row("From", esc(who))}${row("Account", account)}${row("Reference", ref)}</table>`,
      `<div style="white-space:pre-wrap;font-size:15px;line-height:1.6;color:${EMAIL.text};border-left:3px solid ${EMAIL.hairline};padding-left:12px">${esc(m.message)}</div>`,
    ].join("\n"),
    footer: "Reply to this email to answer. Your reply goes to the sender.",
  });
  return { subject, text, html };
}

/**
 * To the person who wrote in. It never repeats their message, so the form
 * cannot be used to send someone else arbitrary text from our domain.
 */
export function buildConfirmationEmail(m: { id: string; topic: ContactTopic; siteUrl: string }): {
  subject: string;
  text: string;
  html: string;
} {
  const ref = shortRef(m.id);
  const subject = "We received your message";
  const lead = `Thank you for writing to ClinicLog MD about: ${topicLabel(m.topic)}. Your reference is ${ref}.`;
  const text = [
    lead,
    "",
    RESPONSE_EXPECTATION,
    "To add something, reply to this email.",
    "",
    "If you did not send this, you can ignore this email.",
    "",
    supportLine(),
    "ClinicLog MD, cliniclogmd.com",
  ].join("\n");
  const html = emailShell({
    eyebrow: "Message received",
    title: "We received your message",
    body: [
      para(esc(lead)),
      para(`${esc(RESPONSE_EXPECTATION)} To add something, reply to this email.`),
      button(m.siteUrl, "Open ClinicLog MD"),
      para("If you did not send this, you can ignore this email.", `margin-top:16px;color:${EMAIL.muted};font-size:13px`),
    ].join("\n"),
    footer: "You receive this because this address was entered on our contact form.",
  });
  return { subject, text, html };
}
