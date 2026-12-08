// A digest built from the sample-mode fixtures, for previews and test sends.
// Never uses a real account's data.

import { buildDemoExperiences, buildDemoProfile } from "../demo/fixtures";
import { computeDigest } from "./content";
import { buildDigestEmail, buildPausedEmail, MAILING_ADDRESS_PLACEHOLDER, type DigestUrls } from "./email";
import { DEFAULT_SEND_DAY, DEFAULT_SEND_HOUR } from "./time";

export function sampleDigest(siteUrl: string, now: Date = new Date(), mailingAddress: string | null = null) {
  const entries = buildDemoExperiences(now).map((e) => ({
    type: e.type,
    hours: e.hours,
    start_date: e.start_date,
    end_date: e.end_date,
    created_at: e.created_at,
    hasDescription: e.description.trim().length > 0,
  }));
  const profile = buildDemoProfile(now);
  const urls: DigestUrls = {
    log: `${siteUrl}/dashboard/new`,
    preferences: `${siteUrl}/profile#emails`,
    unsubscribe: `${siteUrl}/profile#emails`,
  };
  const content = computeDigest({ entries, accountCreatedAt: "2025-01-01T00:00:00Z", graduationYear: profile.graduationYear, amcasTarget: profile.amcasTarget, now });
  const address = mailingAddress ?? MAILING_ADDRESS_PLACEHOLDER;
  return {
    content,
    digest: buildDigestEmail(content, urls, { sendDay: DEFAULT_SEND_DAY, sendHour: DEFAULT_SEND_HOUR, mailingAddress: address }),
    paused: buildPausedEmail(urls, address),
  };
}
