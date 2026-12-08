import type { Metadata } from "next";
import PublicPage from "@/components/PublicPage";
import { createClient } from "@/lib/supabase/server";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/config/contact";
import { RESPONSE_EXPECTATION, topicFromParam } from "@/lib/contact";
import ContactForm from "./ContactForm";

export const metadata: Metadata = {
  description: "Contact ClinicLog MD support about a bug, your account, a data or privacy request, or feedback.",
};

export default async function ContactPage({ searchParams }: { searchParams?: Promise<{ topic?: string | string[] }> }) {
  const params = await searchParams;
  const topic = topicFromParam(params?.topic) ?? "";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <PublicPage>
      <div className="grid lg:grid-cols-12" style={{ gap: "var(--sp-6)" }}>
        <div className="lg:col-span-5">
          <h1 className="text-3xl">Contact support</h1>
          <p className="measure" style={{ color: "var(--text-muted)", marginTop: "var(--sp-2)" }}>
            Report a bug, ask about your account or billing, or send feedback. {RESPONSE_EXPECTATION}
          </p>
          <p className="measure text-sm" style={{ color: "var(--text-muted)", marginTop: "var(--sp-3)" }}>
            For a copy of your data or to delete your account, you can also do it yourself on your Profile page.
            Choose &ldquo;Data or privacy request&rdquo; for anything else about your data.
          </p>
          <p className="measure text-sm" style={{ color: "var(--text-muted)", marginTop: "var(--sp-3)" }}>
            Prefer email? Write to <a href={supportMailto({ subject: "ClinicLog MD support" })} className="link">{SUPPORT_EMAIL}</a>.
          </p>
        </div>
        <div className="lg:col-span-7">
          <ContactForm initialTopic={topic} initialEmail={user?.email ?? ""} supportEmail={SUPPORT_EMAIL} />
        </div>
      </div>
    </PublicPage>
  );
}
