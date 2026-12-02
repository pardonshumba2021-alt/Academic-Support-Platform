"use client";
import Link from "next/link";
import { useState } from "react";
import { Menu, X, GraduationCap, MessageCircle, Globe } from "lucide-react";
import { SOCIAL_DEFAULTS, WHATSAPP_LINK, LANGUAGES, CURRENCIES } from "@/lib/constants";
import SocialLinksRow from "./SocialLinks";

export default function Header({ socialLinks }: { socialLinks?: any }) {
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/", label: "Home" }, { href: "/services", label: "Services" },
    { href: "/payments", label: "Payments" }, { href: "/founders", label: "Founders" }, { href: "/testimonials", label: "Testimonials" }, { href: "/plagiarism-checker", label: "Plagiarism Checker" },
    { href: "/resources", label: "Resources" }, { href: "/faq", label: "FAQs" }, { href: "/contact", label: "Contact" },
  ];
  return (
    <header className="sticky top-0 z-40 bg-navy text-white shadow">
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="bg-navy-dark text-xs">
        <div className="mx-auto max-w-7xl px-4 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-white/70">🌍 Serving students worldwide • Online • USD / ZWL / EUR / GBP</p>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1"><Globe className="w-3 h-3" /><span className="sr-only">Language</span><select aria-label="Language" className="bg-transparent text-white text-xs outline-none"><option className="text-black">English</option><option className="text-black">Shona</option><option className="text-black">Kiswahili</option><option className="text-black">Chinese</option></select></label>
            <label><span className="sr-only">Currency</span><select aria-label="Currency" className="bg-transparent text-white text-xs outline-none">{CURRENCIES.map(c => <option key={c} className="text-black">{c}</option>)}</select></label>
            <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="bg-[#25D366] text-white px-3 py-1 rounded-full font-bold flex items-center gap-1"><MessageCircle className="w-3 h-3" />WhatsApp</a>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 flex items-center justify-between h-16">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
          <GraduationCap className="w-7 h-7 text-amber" aria-hidden />
          <span className="hidden sm:inline">ACADEMIC SUPPORT PLATFORM</span><span className="sm:hidden">ASP</span>
        </Link>
        <nav className="hidden lg:flex items-center gap-5" aria-label="Main">
          {links.map(l => <Link key={l.href} href={l.href} className="text-sm hover:text-amber">{l.label}</Link>)}
          <Link href="/founder-login" className="text-xs border border-amber text-amber px-3 py-1.5 rounded-full font-bold">Founder Login</Link>
          <Link href="/login" className="text-sm border border-white/40 px-3 py-1.5 rounded">Login</Link>
          <Link href="/register" className="text-sm bg-teal px-4 py-2 rounded font-semibold hover:bg-teal-dark">Get Started</Link>
        </nav>
        <button className="lg:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu" aria-expanded={open}>{open ? <X /> : <Menu />}</button>
      </div>
      <div className="hidden lg:block border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-2 flex items-center justify-between">
          <SocialLinksRow links={socialLinks} compact />
          <p className="text-xs text-white/50">Follow us • LinkedIn • TikTok • Facebook • GitHub • X • Instagram • YouTube</p>
        </div>
      </div>
      {open && (
        <nav className="lg:hidden bg-navy-light px-4 pb-4 flex flex-col gap-3" aria-label="Mobile">
          {links.map(l => <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</Link>)}
          <Link href="/founder-login" onClick={() => setOpen(false)} className="border border-amber text-amber px-3 py-2 rounded text-center font-bold">Founder Login</Link>
          <Link href="/login" onClick={() => setOpen(false)}>Login</Link>
          <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="bg-[#25D366] text-white px-4 py-2 rounded text-center font-bold">💬 WhatsApp Us</a>
          <div className="pt-2 border-t border-white/10"><SocialLinksRow links={socialLinks} /></div>
        </nav>
      )}
    </header>
  );
}
