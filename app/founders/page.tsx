import { Mail, Phone, MessageCircle } from "lucide-react";
import { publicConfig } from "@/lib/management/public-config";
import { buildFounderContacts } from "@/lib/documents/brand";
import FounderMediaViewer, {
  FounderAvatar,
  FounderEssentialLinks,
  FounderSocialBadges,
} from "@/components/FounderMediaViewer";

export const metadata = {
  title: "The Founders",
  description:
    "Meet Pardon Shumba and Tatenda Makuvaza — biographies, photos, videos, direct contacts, social media handles, and essential links.",
};

export default async function Page() {
  const c = await publicConfig();
  const contacts = buildFounderContacts(c.founders, c.business);

  return (
    <div className="mx-auto max-w-6xl px-4 py-14">
      <p className="text-xs font-bold uppercase tracking-wider text-teal">Partnership Leadership</p>
      <h1 className="text-3xl md:text-4xl font-bold text-navy mt-1">The founders</h1>
      <p className="text-slate-600 mt-3 max-w-2xl">
        Both co-founders are directly available to discuss learning goals, research support, written
        quotes, and student enquiries.
      </p>

      <div className="grid lg:grid-cols-2 gap-8 mt-8 items-start">
        {contacts.map((f) => (
          <article
            className="border border-slate-200 rounded-2xl p-7 bg-white shadow-sm flex flex-col gap-6"
            key={f.key}
          >
            {/* Header with portrait avatar */}
            <div className="flex items-start gap-4">
              <FounderAvatar founder={f} size="lg" />
              <div className="min-w-0">
                <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal/10 text-teal">
                  Co-Founder
                </span>
                <h2 className="font-bold text-2xl text-navy mt-1.5 leading-tight">{f.name}</h2>
                {f.role && <p className="text-sm font-medium text-teal mt-1">{f.role}</p>}
              </div>
            </div>

            {/* Biography */}
            <div className="public-copy text-slate-700 text-sm leading-relaxed whitespace-pre-line">
              {f.bio ||
                "Co-Founder — biography will be published here once confirmed by the owners."}
            </div>

            {/* Videos & photo gallery (rendered when owner uploads/adds media) */}
            <FounderMediaViewer founder={f} />

            {/* Custom essential links (Scholar, CV, ResearchGate, portfolios, etc.) */}
            <FounderEssentialLinks founder={f} />

            {/* Direct contacts & all social media handles */}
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
                    className="inline-flex items-center gap-1.5 bg-[#25D366] text-white text-xs font-bold px-3.5 py-1.5 rounded-full hover:bg-[#1eb85a]"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp {f.shortName}
                  </a>
                )}
                <FounderSocialBadges founder={f} />
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
