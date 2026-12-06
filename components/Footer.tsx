import Link from "next/link";
import {
  Linkedin,
  Facebook,
  Github,
  Twitter,
  Instagram,
  Youtube,
  MessageCircle,
  Music2,
  Globe,
  Mail,
  Phone,
  MapPin,
} from "lucide-react";
import { buildFounderContacts, founderSocialEntries } from "@/lib/documents/brand";
import type { SocialLinks } from "@/lib/types";

const ICONS: Record<string, any> = {
  linkedin: Linkedin,
  facebook: Facebook,
  github: Github,
  x: Twitter,
  instagram: Instagram,
  youtube: Youtube,
  whatsapp: MessageCircle,
  tiktok: Music2,
  website: Globe,
  email: Mail,
};

export default function Footer({
  socialLinks,
  business,
  founders,
}: {
  socialLinks?: SocialLinks;
  business?: any;
  founders?: any;
}) {
  const links = socialLinks || {};
  const contacts = buildFounderContacts(founders, business);
  const displayName =
    String(business?.name || "Academic Support Platform").trim() || "Academic Support Platform";
  const address = String(business?.address || "").trim();
  const entries = Object.entries(links).filter(
    ([, v]) => v && (String(v).startsWith("http") || String(v).startsWith("mailto")),
  );

  return (
    <footer className="bg-navy text-white mt-16">
      <div className="mx-auto max-w-7xl px-4 py-12 grid md:grid-cols-5 gap-8">
        <div className="md:col-span-2">
          <p className="font-bold uppercase">{displayName}</p>
          <p className="text-sm text-white/70 mt-2">
            Learn with confidence. Study with integrity.
            <br />
            Founded by {contacts.map((c) => c.name).join(" & ")}.
          </p>
          {address && (
            <p className="inline-flex items-start gap-1.5 text-xs text-white/80 mt-2.5">
              <MapPin className="w-3.5 h-3.5 text-amber shrink-0 mt-0.5" />
              <span>{address}</span>
            </p>
          )}
          <div className="grid sm:grid-cols-2 gap-3 mt-5">
            {contacts.map((c) => (
              <div
                key={c.key}
                className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-2"
              >
                <p className="font-semibold text-sm text-white leading-tight">{c.name}</p>
                <div className="flex flex-col gap-1.5 text-xs text-white/80">
                  {c.email && (
                    <a
                      href={`mailto:${c.email}`}
                      className="inline-flex items-center gap-1.5 hover:text-amber break-all"
                    >
                      <Mail className="w-3.5 h-3.5 shrink-0 text-amber" />
                      {c.email}
                    </a>
                  )}
                  {c.phoneHref && (
                    <a
                      href={`tel:${c.phoneHref}`}
                      className="inline-flex items-center gap-1.5 hover:text-amber"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0 text-amber" />
                      {c.phone}
                    </a>
                  )}
                </div>
                {c.whatsappUrl && (
                  <a
                    href={c.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 bg-[#25D366] text-white px-3 py-1.5 rounded-full font-bold text-xs hover:bg-[#1eb85a]"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp {c.shortName}
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
        <nav aria-label="Footer">
          <p className="font-semibold mb-3">Platform</p>
          <ul className="space-y-2 text-sm text-white/80">
            <li><Link href="/services">Services</Link></li>
            <li><Link href="/payments">Payments</Link></li>
            <li><Link href="/founders">Founders</Link></li>
            <li><Link href="/contact">Contact Us</Link></li>
            <li><Link href="/resources">Resources</Link></li>
            <li><Link href="/faq">FAQs</Link></li>
            <li><Link href="/ai">AI Assistant</Link></li>
            <li><Link href="/testimonials">Testimonials</Link></li>
            <li><Link href="/plagiarism-checker">Plagiarism Checker</Link></li>
          </ul>
        </nav>
        <nav aria-label="Legal">
          <p className="font-semibold mb-3">Legal &amp; Access</p>
          <ul className="space-y-2 text-sm text-white/80">
            <li><Link href="/integrity-policy">Integrity Policy</Link></li>
            <li><Link href="/privacy">Privacy Notice</Link></li>
            <li><Link href="/terms">Terms</Link></li>
            <li><Link href="/accessibility">Accessibility</Link></li>
            <li><Link href="/founder-login">Founder Login</Link></li>
          </ul>
        </nav>
        <div>
          <p className="font-semibold mb-3">Download the App</p>
          <Link
            href="/download"
            className="inline-flex items-center gap-2 bg-amber text-navy font-bold text-xs px-4 py-2.5 rounded-full hover:bg-amber/90 transition mb-5"
          >
            Download ASP App →
          </Link>
          <p className="text-[11px] text-white/60 -mt-3.5 mb-5">
            Android · iOS · Windows · macOS
          </p>
          <p className="font-semibold mb-3">Connect With Founders</p>
          <div className="space-y-3 text-xs text-white/80">
            {contacts.map((c) => {
              const socials = founderSocialEntries(c);
              if (!socials.length) return null;
              return (
                <div key={c.key}>
                  <p className="text-white/60 mb-1.5">{c.shortName}</p>
                  <div className="flex flex-wrap gap-2">
                    {socials.map((s) => {
                      const Icon = ICONS[s.id] || Globe;
                      return (
                        <a
                          key={s.id}
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${c.name} ${s.label}`}
                          title={`${c.name} — ${s.label}`}
                          className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-teal"
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          {entries.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-4">
              {entries.map(([key, url]) => {
                const Icon = ICONS[key] || Globe;
                return (
                  <a
                    key={key}
                    href={url as string}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={key}
                    className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-teal"
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-white/60">
        © {new Date().getFullYear()} {displayName.toUpperCase()} •{" "}
        {business?.structure || "Partnership"} •{" "}
        {String(business?.target_markets || "").trim() || "Learning support worldwide"}
      </div>
    </footer>
  );
}
