// The weekly digest and the one-time "paused" email. HTML with inline
// styles in the shared shell (light and dark), plus a plain-text version.
// Counts and dates only: no entry text of any kind.

import { EMAIL, EMAIL_STYLE, button, emailShell, esc, para, supportLine } from "../emailBrand";
import { PALETTE as P } from "../palette";
import { DAY_NAMES, hourLabel } from "./time";
import { digestSubject, hoursText, type DigestContent } from "./content";

export interface DigestUrls {
  log: string;
  preferences: string;
  unsubscribe: string;
}

export interface DigestEmail {
  subject: string;
  preheader: string;
  html: string;
  text: string;
}

/** Shown only in previews and test sends when no address is configured. */
export const MAILING_ADDRESS_PLACEHOLDER = "[Mailing address goes here: set EMAIL_MAILING_ADDRESS]";

function textBar(share: number): string {
  const filled = Math.round(share * 10);
  return `[${"#".repeat(filled)}${"-".repeat(10 - filled)}]`;
}

function footerHtml(urls: DigestUrls, schedule: string, mailingAddress: string | null): string {
  const address = mailingAddress ? `<br>${esc(mailingAddress)}` : "";
  return `You get this weekly summary ${esc(schedule)} because it is on for your account. <a href="${esc(urls.preferences)}" style="${EMAIL_STYLE.link}">Email preferences</a> · <a href="${esc(urls.unsubscribe)}" style="${EMAIL_STYLE.link}">Unsubscribe</a>${address}`;
}

function footerText(urls: DigestUrls, schedule: string, mailingAddress: string | null): string[] {
  return [
    `You get this weekly summary ${schedule} because it is on for your account.`,
    `Email preferences: ${urls.preferences}`,
    `Unsubscribe: ${urls.unsubscribe}`,
    supportLine(),
    ...(mailingAddress ? [mailingAddress] : []),
    "ClinicLog MD, cliniclogmd.com",
  ];
}

export function scheduleText(day: number, hour: number): string {
  return `on ${DAY_NAMES[day] ?? "Sunday"}s at ${hourLabel(hour)}`;
}

export function buildDigestEmail(
  c: DigestContent,
  urls: DigestUrls,
  opts: { sendDay: number; sendHour: number; mailingAddress: string | null },
): DigestEmail {
  const subject = digestSubject(c);
  const weekLine =
    c.weekEntries > 0
      ? `${hoursText(c.weekHours)} hours across ${c.weekEntries} new ${c.weekEntries === 1 ? "entry" : "entries"} this week.`
      : "No new entries this week.";
  const preheader = `${weekLine} ${c.nextStep.text}`.slice(0, 140);
  const schedule = scheduleText(opts.sendDay, opts.sendHour);
  const streak = c.streakWeeks > 1 ? `New entries ${c.streakWeeks} weeks in a row.` : null;

  const cell = `padding:8px 0;border-bottom:1px solid ${EMAIL.hairline};font-size:15px`;
  const stats = `<table role="presentation" style="width:100%;border-collapse:collapse;margin-bottom:16px">
<tr><td class="cl-muted" style="${cell};color:${EMAIL.muted}">Hours logged this week</td><td style="${cell};text-align:right;font-size:21px;font-weight:600;color:${EMAIL.text}">${hoursText(c.weekHours)}</td></tr>
<tr><td class="cl-muted" style="${cell};color:${EMAIL.muted}">Entries added this week</td><td style="${cell};text-align:right;font-size:21px;font-weight:600;color:${EMAIL.text}">${c.weekEntries}</td></tr>
<tr><td class="cl-muted" style="${cell};color:${EMAIL.muted}">Total hours</td><td style="${cell};text-align:right;font-weight:600;color:${EMAIL.text}">${hoursText(c.totalHours)}</td></tr>
<tr><td class="cl-muted" style="${cell};color:${EMAIL.muted}">Total entries</td><td style="${cell};text-align:right;font-weight:600;color:${EMAIL.text}">${c.totalEntries}</td></tr>
</table>`;

  const bars = c.benchmarks
    .map((b) => {
      const pct = Math.round(b.share * 100);
      return `<tr><td style="padding:6px 0;font-size:15px;color:${EMAIL.text};width:34%">${esc(b.label[0].toUpperCase() + b.label.slice(1))}</td>
<td style="padding:6px 8px"><table role="presentation" style="width:100%;border-collapse:collapse"><tr>${pct > 0 ? `<td style="width:${pct}%;height:8px;background:${P.gold500};border-radius:2px;line-height:8px"></td>` : ""}${pct < 100 ? `<td style="height:8px;background:${EMAIL.hairline};border-radius:2px;line-height:8px"></td>` : ""}</tr></table></td>
<td class="cl-muted" style="padding:6px 0;font-size:13px;color:${EMAIL.muted};text-align:right;white-space:nowrap">${hoursText(b.hours)} of ${b.benchmark}</td></tr>`;
    })
    .join("\n");

  const html = emailShell({
    eyebrow: "Weekly summary",
    title: weekLine,
    preheader,
    body: [
      stats,
      `<p class="cl-muted" style="margin:0 0 4px;font-size:13px;color:${EMAIL.muted}">Against common benchmarks many applicants use. No school requires them.</p>`,
      `<table role="presentation" style="width:100%;border-collapse:collapse;margin-bottom:16px">${bars}</table>`,
      `<p style="margin:0 0 4px;font-size:13px;font-weight:600;color:${EMAIL.text}">Next step</p>`,
      para(esc(c.nextStep.text), `border-left:3px solid ${P.gold500};padding-left:12px`),
      streak ? para(esc(streak), `color:${EMAIL.muted};font-size:15px`) : "",
      button(urls.log, "Log hours"),
    ].join("\n"),
    footer: footerHtml(urls, schedule, opts.mailingAddress),
  });

  const text = [
    "ClinicLog MD weekly summary",
    "",
    weekLine,
    "",
    `Hours logged this week: ${hoursText(c.weekHours)}`,
    `Entries added this week: ${c.weekEntries}`,
    `Total hours: ${hoursText(c.totalHours)}`,
    `Total entries: ${c.totalEntries}`,
    "",
    "Against common benchmarks many applicants use (not requirements):",
    ...c.benchmarks.map((b) => `  ${b.label.padEnd(12)} ${textBar(b.share)} ${hoursText(b.hours)} of ${b.benchmark}`),
    "",
    `Next step: ${c.nextStep.text}`,
    ...(streak ? ["", streak] : []),
    "",
    `Log hours: ${urls.log}`,
    "",
    ...footerText(urls, schedule, opts.mailingAddress),
  ].join("\n");

  return { subject, preheader, html, text };
}

/** Sent once, instead of the digest, when it pauses after 4 ignored weeks. */
export function buildPausedEmail(urls: DigestUrls, mailingAddress: string | null): DigestEmail {
  const subject = "We paused your ClinicLog weekly summary";
  const preheader = "You have not opened ClinicLog MD in a while, so we stopped the weekly email.";
  const lead = "You have not signed in or logged hours since the last few summaries, so we stopped sending them. Your entries are safe and unchanged.";
  const again = "To get the weekly summary again, turn it back on in your email preferences.";
  const html = emailShell({
    eyebrow: "Weekly summary",
    title: "We paused your weekly summary",
    preheader,
    body: [para(esc(lead)), para(esc(again)), button(urls.preferences, "Email preferences")].join("\n"),
    footer: `This is the last weekly summary email until you turn it back on.${mailingAddress ? `<br>${esc(mailingAddress)}` : ""}`,
  });
  const text = [
    "We paused your weekly summary",
    "",
    lead,
    again,
    `Email preferences: ${urls.preferences}`,
    "",
    "This is the last weekly summary email until you turn it back on.",
    supportLine(),
    ...(mailingAddress ? [mailingAddress] : []),
    "ClinicLog MD, cliniclogmd.com",
  ].join("\n");
  return { subject, preheader, html, text };
}
