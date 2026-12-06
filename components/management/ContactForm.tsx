"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Send } from "lucide-react";
import { submitPublicEnquiryAction } from "@/lib/enquiries/actions";
import {
  ACADEMIC_LEVEL_OPTIONS,
  ENQUIRY_CATEGORIES,
  ENQUIRY_PREFERRED_CONTACTS,
} from "@/lib/enquiries/types";

type Props = {
  policyId?: string;
  hasPublishedPrivacy?: boolean;
};

export default function ContactForm({ policyId = "", hasPublishedPrivacy = true }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [doneCode, setDoneCode] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    const r = await submitPublicEnquiryAction({
      name: f.get("name"),
      email: f.get("email"),
      phone: f.get("phone"),
      category: f.get("category"),
      academic_level: f.get("academic_level"),
      preferred_contact: f.get("preferred_contact"),
      subject: f.get("subject"),
      message: f.get("message"),
      consent: f.get("consent") === "on",
      policy_id: policyId,
      website: f.get("website"),
    });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setDoneCode(r.enquiry_code);
  }

  if (doneCode) {
    return (
      <div
        role="status"
        className="border border-teal/40 bg-teal/5 rounded-2xl p-7 max-w-2xl space-y-4"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-teal shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal">
              Enquiry Received · {doneCode}
            </p>
            <h2 className="font-bold text-xl text-navy mt-1">
              Thank you — your message is in our team inbox.
            </h2>
            <p className="text-sm text-slate-700 mt-2 leading-relaxed">
              Please keep reference code <strong className="font-mono text-navy">{doneCode}</strong>{" "}
              handy if you follow up via WhatsApp or email. Our co-founders have been alerted and
              will review your enquiry; no turnaround, fee, or engagement is confirmed until agreed
              in writing.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => setDoneCode(null)}
            className="border border-navy/25 text-navy px-4 py-2 rounded-lg text-sm font-semibold hover:bg-navy hover:text-white transition"
          >
            Send another enquiry
          </button>
          <Link
            href="/register"
            className="bg-teal text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-teal-dark transition"
          >
            Create a student account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      className="border border-slate-200 bg-white shadow-sm rounded-2xl p-6 md:p-8 space-y-5 max-w-3xl"
      onSubmit={submit}
    >
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-teal">Online Enquiry Form</p>
        <h2 className="font-bold text-xl text-navy mt-1">Send an enquiry</h2>
        <p className="text-sm text-slate-600 mt-1">
          Your message goes straight to our founders&apos; Enquiries inbox with a tracking reference
          number. Already a registered learner? You can also request a 1-on-1 session inside{" "}
          <Link href="/dashboard/appointments" className="text-teal font-medium underline">
            Appointments
          </Link>
          .
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block text-sm font-medium text-navy">
          Your full name *
          <input
            className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 mt-1.5 text-sm font-normal focus:outline-none focus:border-teal"
            name="name"
            type="text"
            minLength={2}
            maxLength={160}
            required
            disabled={busy}
            placeholder="e.g. Tatenda Moyo"
          />
        </label>

        <label className="block text-sm font-medium text-navy">
          Your email address *
          <input
            className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 mt-1.5 text-sm font-normal focus:outline-none focus:border-teal"
            name="email"
            type="email"
            maxLength={254}
            required
            disabled={busy}
            placeholder="name@example.com"
          />
        </label>

        <label className="block text-sm font-medium text-navy">
          Phone / WhatsApp <span className="text-slate-400 font-normal">(optional)</span>
          <input
            className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 mt-1.5 text-sm font-normal focus:outline-none focus:border-teal"
            name="phone"
            type="tel"
            maxLength={40}
            disabled={busy}
            placeholder="+263 77 123 4567"
          />
        </label>

        <label className="block text-sm font-medium text-navy">
          Preferred reply channel
          <select
            className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 mt-1.5 text-sm font-normal bg-white focus:outline-none focus:border-teal"
            name="preferred_contact"
            defaultValue="either"
            disabled={busy}
          >
            {ENQUIRY_PREFERRED_CONTACTS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-medium text-navy">
          Support topic
          <select
            className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 mt-1.5 text-sm font-normal bg-white focus:outline-none focus:border-teal"
            name="category"
            defaultValue="general"
            disabled={busy}
          >
            {ENQUIRY_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-medium text-navy">
          Academic level <span className="text-slate-400 font-normal">(optional)</span>
          <select
            className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 mt-1.5 text-sm font-normal bg-white focus:outline-none focus:border-teal"
            name="academic_level"
            defaultValue=""
            disabled={busy}
          >
            <option value="">Select level (optional)</option>
            {ACADEMIC_LEVEL_OPTIONS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block text-sm font-medium text-navy">
        Subject *
        <input
          className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 mt-1.5 text-sm font-normal focus:outline-none focus:border-teal"
          name="subject"
          type="text"
          minLength={2}
          maxLength={200}
          required
          disabled={busy}
          placeholder="e.g. Research proposal coaching & quotation request"
        />
      </label>

      <label className="block text-sm font-medium text-navy">
        What support are you looking for? *
        <textarea
          className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 mt-1.5 text-sm font-normal focus:outline-none focus:border-teal"
          rows={5}
          name="message"
          required
          minLength={10}
          maxLength={5000}
          disabled={busy}
          placeholder="Describe your subject area, learning goals, preferred timeline, and whether you need a written quotation or a coaching session…"
        />
      </label>

      {/* Anti-spam honeypot */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px" }}>
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <label className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed">
        <input
          type="checkbox"
          name="consent"
          required
          disabled={busy}
          className="mt-1 rounded border-slate-300 text-teal focus:ring-teal"
        />
        <span>
          {hasPublishedPrivacy ? (
            <>
              I have read the{" "}
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-teal underline font-medium"
              >
                Privacy Notice
              </a>{" "}
              and consent to my contact details being used solely to respond to this enquiry.
            </>
          ) : (
            <>
              I consent to my contact details being stored securely and used solely to respond to
              this enquiry (see{" "}
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-teal underline font-medium"
              >
                Privacy Notice
              </a>
              ).
            </>
          )}{" "}
          I will not submit sensitive child, health, national ID, payment PIN, or confidential
          documents through this public form.
        </span>
      </label>

      {error && (
        <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button
          disabled={busy}
          className="inline-flex items-center gap-2 bg-teal text-white px-6 py-3 rounded-lg font-semibold text-sm hover:bg-teal-dark transition disabled:opacity-60"
        >
          <Send className="w-4 h-4" />
          {busy ? "Sending…" : "Send enquiry"}
        </button>
        <p className="text-xs text-slate-500">
          No turnaround, price, or engagement is confirmed by submission alone.
        </p>
      </div>
    </form>
  );
}
