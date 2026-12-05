import Link from "next/link";
import { Mail, Phone, MessageCircle, Users, Sparkles, MapPin } from "lucide-react";
import { publicConfig, publishedPolicy } from "@/lib/management/public-config";
import { buildFounderContacts, uniqueEmails } from "@/lib/documents/brand";
import {
  FounderAvatar,
  FounderEssentialLinks,
  FounderSocialBadges,
} from "@/components/FounderMediaViewer";
import ContactForm from "@/components/management/ContactForm";

export const metadata = { title: "Contact" };

export default async function Page() {
  const [c, notice] = await Promise.all([publicConfig(), publishedPolicy("privacy")]);
  const b = c.business;
  const contacts = buildFounderContacts(c.founders, b);
  const allEmails = uniqueEmails(contacts, b.public_email);
  const mailBothHref =
    allEmails.length > 1
      ? `mailto:${allEmails.map((e) => encodeURIComponent(e)).join(",")}?subject=${encodeURIComponent(
          `Enquiry — ${b.name || "Academic Support Platform"}`,
        )}`
      : null;

  const contactName =
    String(b.legal_name || "").trim().toLowerCase() === "the partnership"
      ? b.name || "the partnership"
      : b.legal_name || b.name || "the partnership";

  return (
    <div className="mx-auto max-w-5xl px-4 py-14">
      <p className="text-xs font-bold uppercase tracking-wider text-teal">
        Direct Co-Founder Support
      </p>
      <h1 className="text-3xl md:text-4xl font-bold text-navy mt-1">Contact {contactName}</h1>
      <p className="text-slate-600 mt-3 max-w-3xl public-copy">
        Reach either of our co-founders directly via WhatsApp, phone, or email for tutoring
        enquiries, research guidance, written quotations, or payment confirmation.{" "}
        {b.target_markets}
      </p>

      {String(b.address || "").trim() && (
        <div className="mt-5 inline-flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-navy">
          <MapPin className="w-4 h-4 text-teal shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Business Address:</span>{" "}
            <span className="text-slate-700">{String(b.address).trim()}</span>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6 my-8">
        {contacts.map((f) => (
          <article
            key={f.key}
            className="border border-slate-200 rounded-2xl p-6 bg-white shadow-sm flex flex-col justify-between gap-5"
          >
            <div>
              <div className="flex items-start gap-3.5">
                <FounderAvatar founder={f} size="md" />
                <div className="min-w-0">
                  <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal/10 text-teal">
                    Co-Founder
                  </span>
                  <h2 className="text-xl font-bold text-navy mt-1.5 leading-tight">{f.name}</h2>
                  {f.role && <p className="text-xs text-slate-600 mt-1">{f.role}</p>}
                </div>
              </div>

              <div className="mt-5 space-y-3 text-sm">
                {f.email && (
                  <a
                    href={`mailto:${f.email}`}
                    className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50 hover:border-teal text-navy transition break-all"
                  >
                    <Mail className="w-4 h-4 text-teal shrink-0" />
                    <span>{f.email}</span>
                  </a>
                )}
                {f.phoneHref && (
                  <a
                    href={`tel:${f.phoneHref}`}
                    className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50 hover:border-teal text-navy transition"
                  >
                    <Phone className="w-4 h-4 text-teal shrink-0" />
                    <span>{f.phone}</span>
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {f.whatsappUrl && (
                  <a
                    href={f.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 bg-[#25D366] text-white px-4 py-2.5 rounded-full font-bold text-sm hover:bg-[#1eb85a]"
                  >
                    <MessageCircle className="w-4 h-4" />
                    WhatsApp {f.shortName}
                  </a>
                )}
                {f.phoneHref && (
                  <a
                    href={`tel:${f.phoneHref}`}
                    className="inline-flex items-center justify-center gap-1.5 border border-navy/25 text-navy px-4 py-2.5 rounded-full font-semibold text-sm hover:bg-navy hover:text-white transition"
                  >
                    <Phone className="w-4 h-4" />
                    Call
                  </a>
                )}
                {f.email && (
                  <a
                    href={`mailto:${f.email}`}
                    className="inline-flex items-center justify-center gap-1.5 border border-navy/25 text-navy px-4 py-2.5 rounded-full font-semibold text-sm hover:bg-navy hover:text-white transition"
                  >
                    <Mail className="w-4 h-4" />
                    Email
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                <FounderSocialBadges founder={f} />
              </div>
              <FounderEssentialLinks founder={f} />
            </div>
          </article>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-4 mb-8">
        {mailBothHref && (
          <div className="rounded-xl bg-navy text-white p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Users className="w-5 h-5 text-amber shrink-0" />
              <div className="min-w-0">
                <p className="font-bold text-sm">Copy both founders on one email</p>
                <p className="text-xs text-white/75 break-all">{allEmails.join(" • ")}</p>
              </div>
            </div>
            <a
              href={mailBothHref}
              className="inline-flex items-center gap-2 bg-amber text-navy font-bold text-xs px-4 py-2 rounded-full hover:opacity-95 shrink-0"
            >
              <Mail className="w-3.5 h-3.5" />
              Email both founders
            </a>
          </div>
        )}

        <div className="rounded-xl border border-teal/30 bg-teal/5 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Sparkles className="w-5 h-5 text-teal shrink-0" />
            <div>
              <p className="font-bold text-sm text-navy">Need instant 24/7 answers?</p>
              <p className="text-xs text-slate-600">
                Ask our built-in AI assistant about services, quotes, and payment methods.
              </p>
            </div>
          </div>
          <Link
            href="/ai"
            className="inline-flex items-center gap-1.5 bg-teal text-white font-bold text-xs px-4 py-2 rounded-full hover:bg-teal-dark shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber" />
            Open AI Assistant
          </Link>
        </div>
      </div>

      {notice ? (
        <ContactForm policyId={notice.id || ""} />
      ) : (
        <p className="border rounded-xl p-6 text-slate-600 bg-slate-50">
          Please use either founder&apos;s direct contact details above. The online message form
          opens once the partnership publishes its privacy notice.
        </p>
      )}
    </div>
  );
}
