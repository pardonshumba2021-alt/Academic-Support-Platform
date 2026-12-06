"use client";
import Link from "next/link";
import { useState } from "react";
import { Menu, X, MessageCircle, Sparkles } from "lucide-react";
import { WHATSAPP_LINK } from "@/lib/constants";
import { buildFounderContacts } from "@/lib/documents/brand";
import SocialLinksRow, { validSocialEntries } from "./SocialLinks";
import { InstallAppButton } from "@/components/pwa/InstallAppProvider";

export default function Header({
  socialLinks,
  business,
  founders,
}: {
  socialLinks?: any;
  business?: any;
  founders?: any;
}) {
  const contacts = buildFounderContacts(founders, business);
  const waContacts = contacts.filter((c) => c.whatsappUrl);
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
      <div className="bg-navy-dark text-xs asp-safe-top">
        <div className="mx-auto max-w-7xl asp-safe-x py-1.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-white/70">{business?.target_markets || "Learning support worldwide"}</p>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="hidden md:inline text-white/80">
              Service languages: {business?.languages || "English"}
            </span>
            <InstallAppButton variant="topbar" />
            <Link
              href="/ai"
              className="border border-amber/70 bg-amber/15 text-amber px-2.5 py-1 rounded-full font-bold inline-flex items-center gap-1 hover:bg-amber hover:text-navy transition"
            >
              <Sparkles className="w-3 h-3" />
              AI Assistant
            </Link>
            {waContacts.length > 0 ? (
              waContacts.map((c) => (
                <a
                  key={c.key}
                  href={c.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Chat with ${c.name} on WhatsApp`}
                  className="bg-[#25D366] text-white px-2.5 py-1 rounded-full font-bold flex items-center gap-1 hover:bg-[#1eb85a]"
                >
                  <MessageCircle className="w-3 h-3" />
                  WhatsApp {c.shortName}
                </a>
              ))
            ) : (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-[#25D366] text-white px-3 py-1 rounded-full font-bold flex items-center gap-1"
              >
                <MessageCircle className="w-3 h-3" />
                WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl asp-safe-x flex items-center justify-between h-16">
        <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 120 120"
            className="w-8 h-8 shrink-0"
            aria-hidden="true"
          >
            <rect width="120" height="120" rx="24" fill="#0A1E31" />
            <rect
              x="6"
              y="6"
              width="108"
              height="108"
              rx="19"
              fill="none"
              stroke="#F2A900"
              strokeWidth="3"
              strokeOpacity="0.75"
            />
            <polygon points="60,23 96,39 60,55 24,39" fill="#F2A900" />
            <path
              d="M38 47v12c0 6 10 11 22 11s22-5 22-11V47l-22 10-22-10z"
              fill="#1E7F7D"
            />
            <line
              x1="92"
              y1="41"
              x2="92"
              y2="62"
              stroke="#F2A900"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="92" cy="64" r="3.6" fill="#F2A900" />
            <text
              x="60"
              y="96"
              fontSize="24"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Georgia, serif"
              fontWeight="700"
              letterSpacing="3"
            >
              ASP
            </text>
          </svg>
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
          className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-md hover:bg-white/10"
          style={{ touchAction: "manipulation" }}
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
        <nav className="lg:hidden bg-navy-light asp-safe-x asp-safe-bottom flex flex-col gap-3" aria-label="Mobile">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
          <Link
            href="/ai"
            onClick={() => setOpen(false)}
            className="text-amber font-semibold inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            AI Assistant
          </Link>
          <InstallAppButton variant="mobile" onAfterClick={() => setOpen(false)} />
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
          {waContacts.length > 0 ? (
            <div className="grid grid-cols-1 gap-2">
              {waContacts.map((c) => (
                <a
                  key={c.key}
                  href={c.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#25D366] text-white px-4 py-2 rounded text-center font-bold text-sm"
                >
                  WhatsApp {c.name} ({c.phone})
                </a>
              ))}
            </div>
          ) : (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-[#25D366] text-white px-4 py-2 rounded text-center font-bold"
            >
              WhatsApp Us
            </a>
          )}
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
