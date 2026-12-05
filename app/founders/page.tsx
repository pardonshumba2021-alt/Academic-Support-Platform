import { Mail, Phone, MessageCircle, Linkedin, Facebook, Music2 } from "lucide-react";
import { publicConfig } from "@/lib/management/public-config";
import { buildFounderContacts } from "@/lib/documents/brand";

export const metadata = { title: "The Founders" };

export default async function Page() {
  const c = await publicConfig();
  const contacts = buildFounderContacts(c.founders, c.business);

  return (
    <div className="mx-auto max-w-5xl px-4 py-14">
      <p className="text-xs font-bold uppercase tracking-wider text-teal">Partnership Leadership</p>
      <h1 className="text-3xl md:text-4xl font-bold text-navy mt-1">The founders</h1>
      <p className="text-slate-600 mt-3 max-w-2xl">
        Both co-founders are directly available to discuss learning goals, research support, written
        quotes, and student enquiries.
      </p>
      <div className="grid md:grid-cols-2 gap-7 mt-8">
        {contacts.map((f) => {
          const socials = [
            { label: "LinkedIn", url: f.linkedin, Icon: Linkedin },
            { label: "Facebook", url: f.facebook, Icon: Facebook },
            { label: "TikTok", url: f.tiktok, Icon: Music2 },
          ].filter((s) => s.url);

          return (
            <article
              className="border border-slate-200 rounded-2xl p-7 bg-white shadow-sm flex flex-col justify-between gap-6"
              key={f.key}
            >
              <div>
                <h2 className="font-bold text-xl text-navy">{f.name}</h2>
                {f.role && <p className="text-sm font-medium text-teal mt-1">{f.role}</p>}
                <div className="public-copy text-slate-600 mt-4 text-sm">
                  {f.bio ||
                    "Co-Founder — biography will be published here once confirmed by the owners."}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="space-y-1.5 text-sm">
                  {f.email && (
                    <a
                      href={`mailto:${f.email}`}
                      className="flex items-center gap-2 text-slate-700 hover:text-teal break-all"
                    >
                      <Mail className="w-4 h-4 text-teal shrink-0" />
                      {f.email}
                    </a>
                  )}
                  {f.phoneHref && (
                    <a
                      href={`tel:${f.phoneHref}`}
                      className="flex items-center gap-2 text-slate-700 hover:text-teal"
                    >
                      <Phone className="w-4 h-4 text-teal shrink-0" />
                      {f.phone}
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {f.whatsappUrl && (
                    <a
                      href={f.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 bg-[#25D366] text-white text-xs font-bold px-3.5 py-2 rounded-full hover:bg-[#1eb85a]"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp {f.shortName}
                    </a>
                  )}
                  {socials.map(({ label, url, Icon }) => (
                    <a
                      key={label}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-navy border border-slate-200 px-3 py-2 rounded-full hover:border-teal hover:text-teal"
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </a>
                  ))}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
