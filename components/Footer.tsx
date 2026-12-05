import Link from "next/link";
import { Linkedin, Facebook, Github, Twitter, Instagram, Youtube, MessageCircle, Music2, Globe, Mail, Phone } from "lucide-react";
import { WHATSAPP_LINK } from "@/lib/constants";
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

export default function Footer({ socialLinks, business }: { socialLinks?: SocialLinks; business?: any }) {
  const links = socialLinks || {};
  const whatsappDigits = String(business?.whatsapp || "").replace(/\D/g, "");
  const whatsapp = whatsappDigits ? `https://wa.me/${whatsappDigits}` : WHATSAPP_LINK;
  const phoneHref = String(business?.phone || "").replace(/[^\d+]/g, "");
  const displayName = String(business?.name || "Academic Support Platform").trim() || "Academic Support Platform";
  const entries = Object.entries(links).filter(
    ([, v]) => v && (String(v).startsWith("http") || String(v).startsWith("mailto")),
  );
  return (
    <footer className="bg-navy text-white mt-16">
      <div className="mx-auto max-w-7xl px-4 py-12 grid md:grid-cols-5 gap-8">
        <div className="md:col-span-2">
          <p className="font-bold uppercase">{displayName}</p>
          <p className="text-sm text-white/70 mt-2">
            Learn with confidence. Study with integrity.<br />
            Founded by Pardon Shumba &amp; Tatenda Makuvaza.
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-[#25D366] text-white px-4 py-2.5 rounded-full font-bold text-sm"
            >
              <MessageCircle className="w-4 h-4" /> Chat on WhatsApp
            </a>
            {phoneHref && (
              <a
                href={`tel:${phoneHref}`}
                className="inline-flex items-center gap-2 border border-white/30 px-4 py-2.5 rounded-full text-sm"
              >
                <Phone className="w-4 h-4" /> Call Us
              </a>
            )}
          </div>
        </div>
        <nav aria-label="Footer">
          <p className="font-semibold mb-3">Platform</p>
          <ul className="space-y-2 text-sm text-white/80">
            <li><Link href="/services">Services</Link></li>
            <li><Link href="/payments">Payments</Link></li>
            <li><Link href="/founders">Founders</Link></li>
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
          <p className="font-semibold mb-3">Follow Us</p>
          <div className="flex flex-wrap gap-2">
            {entries.map(([key, url]) => {
              const Icon = ICONS[key] || Globe;
              return (
                <a
                  key={key}
                  href={url as string}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={key}
                  className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center hover:bg-teal"
                >
                  <Icon className="w-4 h-4" />
                </a>
              );
            })}
          </div>
          {business?.public_email && (
            <a href={`mailto:${business.public_email}`} className="text-sm text-white/80 inline-block mt-5">
              {business.public_email}
            </a>
          )}
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-white/60">
        © {new Date().getFullYear()} {displayName.toUpperCase()} • {business?.structure || "Partnership"} • {business?.target_markets || "Learning support worldwide"}
      </div>
    </footer>
  );
}
