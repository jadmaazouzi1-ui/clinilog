This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Support contact

Every contact address in the app comes from `src/lib/config/contact.ts`
(`SUPPORT_EMAIL`, `SUPPORT_NAME`, `supportMailto()`). It reads
`NEXT_PUBLIC_SUPPORT_EMAIL` and falls back to `cliniclogmd@gmail.com`. Do not
hardcode an address anywhere else.

- Public contact form: `/contact` (works signed out). Messages are stored in
  `support_messages` (service role only) and sent to `SUPPORT_EMAIL`.
- Emails are sent through Resend from `EMAIL_FROM` (default
  `ClinicLog MD <noreply@your-domain>`) with Reply-To `EMAIL_REPLY_TO`
  (default `SUPPORT_EMAIL`). See `src/lib/email/`.
- DNS, forwarding and Resend setup: `EMAIL_SETUP.md`.

To reach the maintainer, use `/contact` or email the support address above.
