"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X, ChevronDown, Download } from "lucide-react";
import SocialLinksRow, { validSocialEntries } from "./SocialLinks";

const REMOVED_AVAILABILITY_RE = /^contact the partnership for current availability\.?$/i;

const PRIMARY_LINKS = [
  { href: "/", label: "Home" },
  { href: "/services", label: "Services" },
  { href: "/payments", label: "Payments" },
  { href: "/founders", label: "Founders" },
  { href: "/resources", label: "Resources" },
  { href: "/contact", label: "Contact" },
];

const MORE_LINKS = [
  { href: "/faq", label: "FAQs & Help", desc: "Common customer questions" },
  { href: "/testimonials", label: "Testimonials", desc: "Verified student feedback" },
  { href: "/plagiarism-checker", label: "Plagiarism Checker", desc: "Status & citation guidance" },
  { href: "/integrity-policy", label: "Integrity Policy", desc: "Authorship & ethics standard" },
  { href: "/download", label: "Download App", desc: "Install on Android, iOS, Windows & macOS", isDownload: true },
];

const ALL_MOBILE_LINKS = [
  { href: "/", label: "Home" },
  { href: "/services", label: "Services" },
  { href: "/payments", label: "Payments" },
  { href: "/founders", label: "Founders" },
  { href: "/resources", label: "Resources" },
  { href: "/faq", label: "FAQs & Help" },
  { href: "/testimonials", label: "Testimonials" },
  { href: "/plagiarism-checker", label: "Plagiarism Checker" },
  { href: "/contact", label: "Contact" },
  { href: "/download", label: "Download App", isDownload: true },
];

export default function Header({
  socialLinks,
  business,
}: {
  socialLinks?: any;
  business?: any;
  founders?: any;
}) {
  const pathname = usePathname() || "/";
  const displayName =
    String(business?.name || "ACADEMIC SUPPORT PLATFORM").trim() || "ACADEMIC SUPPORT PLATFORM";
  const hasSocial = validSocialEntries(socialLinks).length > 0;
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const [moreOpenForPath, setMoreOpenForPath] = useState<string | null>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  const open = openForPath === pathname;
  const moreOpen = moreOpenForPath === pathname;
  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    setOpenForPath((prev) => {
      const curr = prev === pathname;
      const target = typeof next === "function" ? next(curr) : next;
      return target ? pathname : null;
    });
  };
  const setMoreOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    setMoreOpenForPath((prev) => {
      const curr = prev === pathname;
      const target = typeof next === "function" ? next(curr) : next;
      return target ? pathname : null;
    });
  };

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const isMoreActive = MORE_LINKS.some((l) => isActive(l.href));

  useEffect(() => {
    if (!moreOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMoreOpenForPath(null);
    }
    function onClick(e: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpenForPath(null);
      }
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [moreOpen]);

  const rawAvailability = String(business?.target_markets || "").trim();
  const availabilityText = REMOVED_AVAILABILITY_RE.test(rawAvailability) ? "" : rawAvailability;
  const languagesText = String(business?.languages || "English").trim() || "English";

  return (
    <header className="sticky top-0 z-40 bg-navy text-white border-b border-white/10 shadow-sm asp-safe-top">
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      {/* Quiet utility / PWA window-controls-overlay strip — hidden on mobile when empty */}
      <div
        className={`bg-navy-dark border-b border-white/10 text-[11px] leading-tight asp-titlebar-strip items-center ${
          availabilityText ? "flex" : "hidden sm:flex"
        }`}
      >
        <div className="mx-auto w-full max-w-7xl asp-titlebar-inner py-1.5 flex items-center gap-3 min-w-0">
          {availabilityText && (
            <>
              <p className="text-white/75 truncate">{availabilityText}</p>
              <span className="hidden sm:inline text-white/25" aria-hidden="true">
                •
              </span>
            </>
          )}
          <span className="hidden sm:inline text-white/60 whitespace-nowrap">
            Language: {languagesText}
          </span>
        </div>
      </div>

      {/* Main single-line navigation bar */}
      <div className="mx-auto max-w-7xl asp-safe-x h-[66px] flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-bold tracking-tight shrink-0 group"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 120 120"
            className="w-9 h-9 shrink-0 transition-transform group-hover:scale-[1.03]"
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
          <span className="hidden xl:inline uppercase text-[13px] tracking-[0.04em] whitespace-nowrap">
            {displayName}
          </span>
          <span className="hidden sm:inline xl:hidden uppercase text-xs tracking-[0.04em] whitespace-nowrap leading-none">
            Academic Support
            <span className="block text-[10px] font-medium text-white/65 tracking-[0.12em] mt-0.5">
              PLATFORM
            </span>
          </span>
          <span className="sm:hidden uppercase text-sm tracking-wider">ASP</span>
        </Link>

        {/* Center primary links */}
        <nav
          className="hidden lg:flex items-center gap-1 xl:gap-1.5"
          aria-label="Main"
        >
          {PRIMARY_LINKS.map((l) => {
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`px-2.5 xl:px-3 py-2 rounded-lg text-[13.5px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "text-amber bg-white/[0.07]"
                    : "text-white/85 hover:text-white hover:bg-white/[0.05]"
                }`}
              >
                {l.label}
              </Link>
            );
          })}

          {/* Secondary links grouped neatly in More dropdown */}
          <div ref={moreRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              className={`inline-flex items-center gap-1 px-2.5 xl:px-3 py-2 rounded-lg text-[13.5px] font-medium whitespace-nowrap transition-colors ${
                isMoreActive || moreOpen
                  ? "text-amber bg-white/[0.07]"
                  : "text-white/85 hover:text-white hover:bg-white/[0.05]"
              }`}
            >
              <span>More</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${moreOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>

            {moreOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 rounded-xl bg-white text-slate-800 shadow-xl border border-slate-200 py-1.5 z-50"
              >
                {MORE_LINKS.map((item) => {
                  const active = isActive(item.href);
                  const isDownload = "isDownload" in item && item.isDownload;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      onClick={() => setMoreOpen(false)}
                      className={`block px-4 py-2.5 transition-colors ${
                        isDownload ? "mt-1 border-t border-slate-100 pt-2.5" : ""
                      } ${
                        active ? "bg-teal/10 text-navy" : "hover:bg-slate-50 text-navy"
                      }`}
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold leading-tight">
                        {isDownload && (
                          <Download className="w-4 h-4 text-teal shrink-0" aria-hidden="true" />
                        )}
                        <span>{item.label}</span>
                      </span>
                      <span className="block text-xs text-slate-500 mt-0.5">{item.desc}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Right authentication controls — single-line, zero wrapping */}
        <div className="hidden lg:flex items-center gap-2 shrink-0 pl-3 border-l border-white/15">
          <Link
            href="/founder-login"
            className="text-xs border border-amber/75 text-amber px-3 py-1.5 rounded-full font-semibold whitespace-nowrap hover:bg-amber hover:text-navy transition-colors"
          >
            Founder Login
          </Link>
          <Link
            href="/login"
            className="text-[13px] border border-white/35 text-white px-3.5 py-1.5 rounded-lg font-medium whitespace-nowrap hover:border-white hover:bg-white/10 transition-colors"
          >
            Login
          </Link>
          <Link
            href="/register"
            className="text-[13px] bg-teal text-white px-4 py-1.5 rounded-lg font-semibold whitespace-nowrap hover:bg-teal-dark transition-colors shadow-sm"
          >
            Get Started
          </Link>
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
          style={{ touchAction: "manipulation" }}
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle menu"
          aria-expanded={open}
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {hasSocial && (
        <div className="hidden lg:block border-t border-white/10 bg-navy-dark/40">
          <div className="mx-auto max-w-7xl px-4 py-1.5 flex items-center justify-between">
            <SocialLinksRow links={socialLinks} compact />
            <p className="text-[11px] text-white/50">Official platform channels</p>
          </div>
        </div>
      )}

      {/* Mobile navigation drawer */}
      {open && (
        <nav
          className="lg:hidden bg-navy-light border-t border-white/10 asp-safe-x asp-safe-bottom pt-2.5 pb-5 max-h-[calc(100dvh-4.25rem)] overflow-y-auto flex flex-col gap-0.5"
          aria-label="Mobile"
        >
          {ALL_MOBILE_LINKS.map((l) => {
            const active = isActive(l.href);
            const isDownload = "isDownload" in l && l.isDownload;
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active ? "bg-white/10 text-amber" : "text-white/90 hover:bg-white/5"
                }`}
              >
                {isDownload && (
                  <Download className="w-4 h-4 text-amber shrink-0" aria-hidden="true" />
                )}
                <span>{l.label}</span>
              </Link>
            );
          })}
          <div className="grid grid-cols-2 gap-2 pt-3 mt-2 border-t border-white/15">
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="border border-white/40 px-3 py-2.5 rounded-lg text-center text-sm font-medium hover:bg-white/10"
            >
              Login
            </Link>
            <Link
              href="/register"
              onClick={() => setOpen(false)}
              className="bg-teal text-white px-3 py-2.5 rounded-lg text-center text-sm font-semibold hover:bg-teal-dark"
            >
              Get Started
            </Link>
          </div>
          <Link
            href="/founder-login"
            onClick={() => setOpen(false)}
            className="mt-2 border border-amber/80 text-amber px-3 py-2.5 rounded-lg text-center text-sm font-semibold hover:bg-amber hover:text-navy transition-colors"
          >
            Founder Login
          </Link>
          {hasSocial && (
            <div className="pt-3 mt-2 border-t border-white/10">
              <SocialLinksRow links={socialLinks} />
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
