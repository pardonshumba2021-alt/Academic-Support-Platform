import { Mail, Phone, MessageCircle, Linkedin, Facebook, Music2, Users } from "lucide-react";
import { publicConfig, publishedPolicy } from "@/lib/management/public-config";
import { buildFounderContacts, uniqueEmails } from "@/lib/documents/brand";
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

      <div className="grid md:grid-cols-2 gap-6 my-8">
        {contacts.map((f) => {
          const socials = [
            { label: "LinkedIn", url: f.linkedin, Icon: Linkedin },
            { label: "Facebook", url: f.facebook, Icon: Facebook },
            { label: "TikTok", url: f.tiktok, Icon: Music2 },
          ].filter((s) => s.url);

          return (
            <article
              key={f.key}
              className="border border-slate-200 rounded-2xl p-6 bg-white shadow-sm flex flex-col justify-between gap-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal/10 text-teal">
                      Co-Founder
                    </span>
                    <h2 className="text-xl font-bold text-navy mt-2">{f.name}</h2>
                    {f.role && <p className="text-sm text-slate-600 mt-1">{f.role}</p>}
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

                {socials.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    <span className="text-xs text-slate-500 mr-1">Profiles:</span>
                    {socials.map(({ label, url, Icon }) => (
                      <a
                        key={label}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-teal px-2.5 py-1 rounded-full bg-slate-100"
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {mailBothHref && (
        <div className="rounded-xl bg-navy text-white p-5 mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-amber shrink-0" />
            <div>
              <p className="font-bold text-sm">Want to copy both founders on one email?</p>
              <p className="text-xs text-white/75 break-all">{allEmails.join("  •  ")}</p>
            </div>
          </div>
          <a
            href={mailBothHref}
            className="inline-flex items-center gap-2 bg-amber text-navy font-bold text-sm px-4 py-2 rounded-full hover:opacity-95"
          >
            <Mail className="w-4 h-4" />
            Email both founders
          </a>
        </div>
      )}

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
