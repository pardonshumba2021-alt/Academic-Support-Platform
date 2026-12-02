import Link from "next/link";
import { Linkedin, Facebook, Github, Twitter, Instagram, Youtube, MessageCircle, Music2, Globe, Mail } from "lucide-react";
import { SOCIAL_DEFAULTS } from "@/lib/constants";
import type { SocialLinks } from "@/lib/types";

const ICONS: Record<string, any> = { linkedin: Linkedin, facebook: Facebook, github: Github, x: Twitter, instagram: Instagram, youtube: Youtube, whatsapp: MessageCircle, tiktok: Music2, website: Globe, email: Mail };

export default function Footer({ socialLinks }: { socialLinks?: SocialLinks }) {
  const links = { ...SOCIAL_DEFAULTS, ...(socialLinks || {}) };
  const entries = Object.entries(links).filter(([, v]) => v && String(v).startsWith("http") || v?.startsWith("mailto"));
  return (
    <footer className="bg-navy text-white mt-16">
      <div className="mx-auto max-w-7xl px-4 py-12 grid md:grid-cols-4 gap-8">
        <div>
          <p className="font-bold">ACADEMIC SUPPORT PLATFORM</p>
          <p className="text-sm text-white/70 mt-2">Learn with confidence. Study with integrity.<br/>Founded by Pardon Shumba & Tatenda Makuvaza.</p>
          <p className="text-xs text-white/50 mt-3">No affiliation with Tatmaq Data Analytics Academy.</p>
        </div>
        <nav aria-label="Footer">
          <p className="font-semibold mb-3">Platform</p>
          <ul className="space-y-2 text-sm text-white/80">
            <li><Link href="/services">Services</Link></li>
            <li><Link href="/founders">Founders</Link></li>
            <li><Link href="/resources">Resources</Link></li>
            <li><Link href="/faq">FAQs</Link></li>
          </ul>
        </nav>
        <nav aria-label="Legal">
          <p className="font-semibold mb-3">Legal</p>
          <ul className="space-y-2 text-sm text-white/80">
            <li><Link href="/integrity-policy">Academic Integrity Policy</Link></li>
            <li><Link href="/privacy">Privacy Notice</Link></li>
            <li><Link href="/terms">Terms of Service</Link></li>
          </ul>
        </nav>
        <div>
          <p className="font-semibold mb-3">Follow Us</p>
          <div className="flex flex-wrap gap-3" aria-label="Social links">
            {entries.map(([key, url]) => {
              const Icon = ICONS[key] || Globe;
              return (
                <a key={key} href={url as string} target="_blank" rel="noopener noreferrer" aria-label={key} className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center hover:bg-teal transition">
                  <Icon className="w-5 h-5" />
                </a>
              );
            })}
          </div>
          <p className="text-xs text-white/50 mt-4">Edit these links anytime in Admin → Settings → Social Links.</p>
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-white/60">
        © {new Date().getFullYear()} ACADEMIC SUPPORT PLATFORM • Harare, Zimbabwe • All prices/services [PLACEHOLDER — OWNER TO CONFIRM] until approved.
      </div>
    </footer>
  );
}
