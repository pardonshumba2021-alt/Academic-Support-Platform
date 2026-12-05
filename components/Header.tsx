"use client";
import Link from "next/link";
import { useState } from "react";
import { Menu, X, GraduationCap, MessageCircle } from "lucide-react";
import { WHATSAPP_LINK } from "@/lib/constants";
import SocialLinksRow, { validSocialEntries } from "./SocialLinks";

export default function Header({ socialLinks, business }: { socialLinks?: any; business?: any }) {
  const whatsappDigits = String(business?.whatsapp || "").replace(/\D/g, "");
  const whatsapp = whatsappDigits ? `https://wa.me/${whatsappDigits}` : WHATSAPP_LINK;
  const displayName =
    String(business?.name || "ACADEMIC SUPPORT PLATFORM").trim() || "ACADEMIC SUPPORT PLATFORM";
  const hasSocial = validSocialEntries(socialLinks).length > 0;
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/", label: "Home" },
    { href: "/services", label: "Services" },
    { href: "/payments", label: "Payments" },
    { href: "/founders", label: "Founders" },
    { href: "/testimonials", label: "Testimonials" },
    { href: "/plagiarism-checker", label: "Plagiarism Checker" },
    { href: "/resources", label: "Resources" },
    { href: "/faq", label: "FAQs" },
    { href: "/contact", label: "Contact" },
  ];
  return (
    <header className="sticky top-0 z-40 bg-navy text-white shadow">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <div className="bg-navy-dark text-xs">
        <div className="mx-auto max-w-7xl px-4 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-white/70">{business?.target_markets || "Learning support worldwide"}</p>
          <div className="flex items-center gap-3">
            <span className="text-white/80">
              Service languages: {business?.languages || "English"}
            </span>
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-[#25D366] text-white px-3 py-1 rounded-full font-bold flex items-center gap-1"
            >
              <MessageCircle className="w-3 h-3" />
              WhatsApp
            </a>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 flex items-center justify-between h-16">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
          <GraduationCap className="w-7 h-7 text-amber" aria-hidden />
          <span className="hidden sm:inline uppercase">{displayName}</span>
          <span className="sm:hidden">ASP</span>
        </Link>
        <nav className="hidden lg:flex items-center gap-5" aria-label="Main">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="text-sm hover:text-amber">
              {l.label}
            </Link>
          ))}
          <Link
            href="/founder-login"
            className="text-xs border border-amber text-amber px-3 py-1.5 rounded-full font-bold"
          >
            Founder Login
          </Link>
          <Link href="/login" className="text-sm border border-white/40 px-3 py-1.5 rounded">
            Login
          </Link>
          <Link
            href="/register"
            className="text-sm bg-teal px-4 py-2 rounded font-semibold hover:bg-teal-dark"
          >
            Get Started
          </Link>
        </nav>
        <button
          type="button"
          className="lg:hidden p-2"
          onClick={() => setOpen(!open)}
          aria-label="Toggle menu"
          aria-expanded={open}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {hasSocial && (
        <div className="hidden lg:block border-t border-white/10">
          <div className="mx-auto max-w-7xl px-4 py-2 flex items-center justify-between">
            <SocialLinksRow links={socialLinks} compact />
            <p className="text-xs text-white/50">Follow us on our official channels</p>
          </div>
        </div>
      )}
      {open && (
        <nav className="lg:hidden bg-navy-light px-4 pb-4 flex flex-col gap-3" aria-label="Mobile">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
          <Link
            href="/founder-login"
            onClick={() => setOpen(false)}
            className="border border-amber text-amber px-3 py-2 rounded text-center font-bold"
          >
            Founder Login
          </Link>
          <Link
            href="/login"
            onClick={() => setOpen(false)}
            className="border border-white/40 px-3 py-2 rounded text-center"
          >
            Login
          </Link>
          <Link
            href="/register"
            onClick={() => setOpen(false)}
            className="bg-teal text-white px-4 py-2 rounded text-center font-semibold"
          >
            Get Started
          </Link>
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-[#25D366] text-white px-4 py-2 rounded text-center font-bold"
          >
            WhatsApp Us
          </a>
          {hasSocial && (
            <div className="pt-2 border-t border-white/10">
              <SocialLinksRow links={socialLinks} />
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
