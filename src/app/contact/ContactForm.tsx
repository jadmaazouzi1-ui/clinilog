"use client";

import { useState } from "react";
import { Notice } from "@/components/ui";
import { CONTACT_TOPICS, MESSAGE_MAX, RESPONSE_EXPECTATION } from "@/lib/contact";

type State = { kind: "idle" } | { kind: "sending" } | { kind: "error"; message: string } | { kind: "sent"; confirmationSent: boolean };

export default function ContactForm({ initialTopic, initialEmail, supportEmail }: { initialTopic: string; initialEmail: string; supportEmail: string }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [length, setLength] = useState(0);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const body = Object.fromEntries(["name", "email", "topic", "message", "website"].map((k) => [k, String(form.get(k) ?? "")]));
    setState({ kind: "sending" });
    try {
      const res = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; confirmationSent?: boolean };
      if (res.ok && data.ok) setState({ kind: "sent", confirmationSent: data.confirmationSent !== false });
      else setState({ kind: "error", message: data.error ?? `Something went wrong. Please email ${supportEmail} instead.` });
    } catch {
      setState({ kind: "error", message: `Could not reach the server. Please email ${supportEmail} instead.` });
    }
  }

  if (state.kind === "sent") {
    return (
      <div className="card" role="status" style={{ padding: "var(--sp-4)" }}>
        <h2 className="text-2xl">Message sent</h2>
        <p style={{ marginTop: "var(--sp-2)" }}>
          Thank you. {state.confirmationSent ? "We sent a confirmation to your email. " : ""}
          {RESPONSE_EXPECTATION}
        </p>
        <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: "var(--sp-2)" }}>
          To add something later, reply to the confirmation email or write to {supportEmail}.
        </p>
      </div>
    );
  }

  const sending = state.kind === "sending";
  return (
    <form onSubmit={onSubmit} className="card" style={{ padding: "var(--sp-4)", display: "grid", gap: "var(--sp-3)" }}>
      <Notice tone="warning" title="Do not include patient information or passwords">
        Leave out names, dates or details that could identify a patient, and never send a password. We will never ask for one.
      </Notice>
      {state.kind === "error" && <Notice tone="danger">{state.message}</Notice>}
      <div>
        <label htmlFor="c-name" className="label">Name <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>(optional)</span></label>
        <input id="c-name" name="name" type="text" maxLength={100} autoComplete="name" className="field" />
      </div>
      <div>
        <label htmlFor="c-email" className="label">Email</label>
        <input id="c-email" name="email" type="email" required maxLength={320} autoComplete="email" className="field" defaultValue={initialEmail} placeholder="you@example.com" aria-describedby="c-email-hint" />
        <p className="hint" id="c-email-hint">We reply to this address.</p>
      </div>
      <div>
        <label htmlFor="c-topic" className="label">Topic</label>
        <select id="c-topic" name="topic" required className="field" defaultValue={initialTopic}>
          <option value="" disabled>Choose a topic</option>
          {CONTACT_TOPICS.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="c-message" className="label">Message</label>
        <textarea id="c-message" name="message" required rows={7} maxLength={MESSAGE_MAX} className="field" aria-describedby="c-message-count" onChange={(e) => setLength(e.target.value.length)} />
        <p className="hint" id="c-message-count" aria-live="polite">{length.toLocaleString("en-US")} of {MESSAGE_MAX.toLocaleString("en-US")} characters</p>
      </div>
      <div className="hp-field" aria-hidden="true">
        <label htmlFor="c-website">Leave this empty</label>
        <input id="c-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <button type="submit" className="btn btn-primary" disabled={sending} style={{ justifySelf: "start" }}>
        {sending ? "Sending" : "Send message"}
      </button>
    </form>
  );
}
