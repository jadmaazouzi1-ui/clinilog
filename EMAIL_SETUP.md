# Email setup for ClinicLog MD

Manual steps to do by hand. Nothing here has been done by code. The domain is
`cliniclogmd.com` and its DNS is hosted by **Netlify DNS**, so every record below
goes in **Netlify > Domains > cliniclogmd.com > DNS settings > Add new record**.

Values in `<angle brackets>` are placeholders. Copy the real value from the
provider's dashboard. Providers sometimes change their hostnames, so if their
dashboard shows something different from this page, trust the dashboard.

What you end up with:

| Purpose | Address | How |
|---|---|---|
| Public support address | `support@cliniclogmd.com` | Forwarded to `cliniclogmd@gmail.com` by ImprovMX |
| Replies from Gmail | `support@cliniclogmd.com` | Gmail "Send mail as" through Resend SMTP |
| App email (contact form, reminders, digest) | `noreply@cliniclogmd.com` | Resend API, Reply-To goes to support |
| Sign-up and password emails | Supabase | Supabase custom SMTP through Resend |

Until step 1 works, the site shows `cliniclogmd@gmail.com` (the default in
`src/lib/config/contact.ts`). Switch only after a test email to
`support@cliniclogmd.com` reaches Gmail.

---

## 1. Forward support@cliniclogmd.com to Gmail (ImprovMX, free)

1. Sign up at improvmx.com with `cliniclogmd@gmail.com` and add the domain `cliniclogmd.com`.
2. Create the alias `support` forwarding to `cliniclogmd@gmail.com`. You may also add `privacy`. Do not use a catch-all: it attracts spam.
3. In Netlify DNS add the MX records ImprovMX shows:

   | Type | Name (host) | Value | Priority | TTL |
   |---|---|---|---|---|
   | MX | `@` (cliniclogmd.com) | `mx1.improvmx.com` | 10 | 3600 |
   | MX | `@` (cliniclogmd.com) | `mx2.improvmx.com` | 20 | 3600 |

4. Add the SPF record for the root domain. **There must be only one SPF (`v=spf1`) TXT record on `cliniclogmd.com`.** If one exists already, merge into it rather than adding a second.

   | Type | Name | Value |
   |---|---|---|
   | TXT | `@` | `v=spf1 include:spf.improvmx.com ~all` |

5. Wait for ImprovMX to show the domain as verified, usually within an hour.
6. From a different account (for example Outlook), send an email to `support@cliniclogmd.com`. Check that it arrives in `cliniclogmd@gmail.com`. If it is in Spam, mark it "Not spam".

## 2. Verify cliniclogmd.com in Resend

1. In Resend, go to **Domains > Add domain** and enter `cliniclogmd.com`. Choose the region closest to your users, such as `us-east-1`.
2. Resend shows records like these. Copy the exact values from Resend:

   | Type | Name | Value | Priority |
   |---|---|---|---|
   | TXT (DKIM) | `resend._domainkey` | `<long p=MIGfMA0... value from Resend>` | |
   | MX (bounces) | `send` | `feedback-smtp.<region>.amazonses.com` | 10 |
   | TXT (SPF) | `send` | `v=spf1 include:amazonses.com ~all` | |

3. **How this avoids an SPF conflict:**
   - Resend's SPF and bounce MX sit on the `send` subdomain (`send.cliniclogmd.com`), not on the root.
   - The root keeps only the ImprovMX SPF from step 1.
   - Each name has exactly one `v=spf1` record, so they never collide.
   - Do not copy `include:amazonses.com` into the root record; it is not needed.
   - Only if you ever send from another service using the root domain (for example Google Workspace), merge it into the single root record, like this: `v=spf1 include:spf.improvmx.com include:_spf.google.com ~all`.
4. Click **Verify** in Resend. It can take from a few minutes up to 48 hours.

## 3. DMARC (start with monitoring only)

Add after SPF and DKIM verify:

| Type | Name | Value |
|---|---|---|
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:support@cliniclogmd.com; adkim=r; aspf=r; pct=100` |

- `p=none` only collects reports and blocks nothing. After two to four weeks of clean reports (DKIM passing for Resend mail), move to `p=quarantine`, then later to `p=reject`.
- Reports go to `support@cliniclogmd.com`, which forwards to Gmail. They are XML attachments. You can filter them into a Gmail label.
- There must be only one `_dmarc` record.

## 4. Reply from support@cliniclogmd.com in Gmail ("Send mail as")

ImprovMX's free plan does not include outgoing SMTP, so use Resend's SMTP, which works once step 2 is verified.

1. In Resend, go to **API Keys > Create API key**. Name it `gmail-send-as`, set permission to **Sending access**, and limit it to the domain `cliniclogmd.com`. Copy it once and keep it in a password manager. This is separate from the app's key.
2. In Gmail (`cliniclogmd@gmail.com`), go to **Settings > See all settings > Accounts and Import > Send mail as > Add another email address**.
   - Name: `ClinicLog MD Support`
   - Email: `support@cliniclogmd.com`
   - Untick "Treat as an alias" so replies to your replies come back to support.
3. SMTP settings:

   | Field | Value |
   |---|---|
   | SMTP server | `smtp.resend.com` |
   | Port | `465` (SSL) or `587` (TLS) |
   | Username | `resend` |
   | Password | `<the gmail-send-as API key>` |

4. Gmail sends a confirmation code to `support@cliniclogmd.com`. It arrives in the same inbox through ImprovMX. Enter it.
5. In **Accounts and Import**, set "When replying to a message" to **Reply from the same address the message was sent to**.
6. Optional: make `support@cliniclogmd.com` the default "From".

## 5. Supabase auth emails through Resend

So sign-up and password reset emails come from your domain:

1. In Supabase, go to **Project Settings > Authentication > SMTP Settings**, then **Enable custom SMTP**. Do not change any other auth security setting.
2. Fill in:
   - Sender email: `noreply@cliniclogmd.com`
   - Sender name: `ClinicLog MD`
   - Host: `smtp.resend.com`, port `465`, username `resend`
   - Password: a Resend API key with sending access (you can create a third key named `supabase-smtp`).
3. When the support address changes, update the footer in `docs/supabase-email-templates/*.html` and paste the templates in again (see that folder's README).

## 6. Netlify environment variables

Set these in **Netlify > Site configuration > Environment variables**, for the production context, then trigger a new deploy (**Deploys > Trigger deploy > Deploy site**). `NEXT_PUBLIC_` values are built into the page, so they need a redeploy to change.

| Variable | Example value | Secret? | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_SUPPORT_EMAIL` | `support@cliniclogmd.com` | No, it is shown on the site | Leave unset until step 1 works; the default is `cliniclogmd@gmail.com` |
| `RESEND_API_KEY` | `re_<...>` | **Yes** | The app's own key, with sending access limited to `cliniclogmd.com` |
| `EMAIL_REPLY_TO` | `support@cliniclogmd.com` | No | Optional. Where replies to app emails go. Defaults to `NEXT_PUBLIC_SUPPORT_EMAIL` |
| `EMAIL_FROM` | `ClinicLog MD <noreply@cliniclogmd.com>` | No | Optional. The default is built from `NEXT_PUBLIC_SITE_URL` and gives the same value |
| `SUPABASE_SERVICE_ROLE_KEY` | (already set) | **Yes** | The contact form needs it to store messages |
| `RATE_LIMIT_SECRET` | (already set) | **Yes** | Without it, the contact form's per-IP and per-email limits are off |

Never put `RESEND_API_KEY` in git, `.env.example` or a `NEXT_PUBLIC_` variable.

## 7. Test deliverability

1. Open `https://www.cliniclogmd.com/contact` signed out. Send a message using a Gmail address you own, then again using an Outlook address you own.
2. Expect two emails each time:
   - The message, in `cliniclogmd@gmail.com`. Its Reply-To should be the address you typed.
   - "We received your message", in the Gmail or Outlook inbox you used. Its Reply-To should be support.
3. **Check headers:**
   - In Gmail, open the email, then **More (three dots) > Show original**. The summary at the top should show:
     - `SPF: PASS` with domain `send.cliniclogmd.com`
     - `DKIM: PASS` with domain `cliniclogmd.com`
     - `DMARC: PASS`
   - In Outlook on the web, open the email, then **More actions > View > View message source**. Search for `Authentication-Results`. You want `spf=pass`, `dkim=pass` and `dmarc=pass` (or `compauth=pass`).
4. Reply to the confirmation from Gmail or Outlook. Check the reply lands in `cliniclogmd@gmail.com`.
5. In `cliniclogmd@gmail.com`, reply to a forwarded contact message using **From: support@cliniclogmd.com**. Check the recipient sees `support@cliniclogmd.com` and that SPF and DKIM pass in their headers.
6. Optional: send one email to the address mail-tester.com gives you and aim for 9/10 or better.
7. If DKIM fails, recheck the `resend._domainkey` value. Netlify sometimes needs long TXT values pasted without quotes.
