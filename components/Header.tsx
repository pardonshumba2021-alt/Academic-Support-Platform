"use client";
import Link from "next/link";
import { useState } from "react";
import { Menu, X, GraduationCap } from "lucide-react";
export default function Header() {
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/", label: "Home" }, { href: "/services", label: "Services" },
    { href: "/founders", label: "Founders" }, { href: "/resources", label: "Resources" },
    { href: "/faq", label: "FAQs" }, { href: "/contact", label: "Contact" },
  ];
  return (
    <header className="sticky top-0 z-40 bg-navy text-white shadow">
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="mx-auto max-w-7xl px-4 flex items-center justify-between h-16">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
          <GraduationCap className="w-7 h-7 text-amber" aria-hidden />
          <span>ACADEMIC SUPPORT PLATFORM</span>
        </Link>
        <nav className="hidden md:flex items-center gap-6" aria-label="Main">
          {links.map(l => <Link key={l.href} href={l.href} className="text-sm hover:text-amber">{l.label}</Link>)}
          <Link href="/login" className="text-sm border border-white/40 px-3 py-1.5 rounded hover:bg-white/10">Login</Link>
          <Link href="/register" className="text-sm bg-teal px-4 py-2 rounded font-semibold hover:bg-teal-dark">Get Started</Link>
        </nav>
        <button className="md:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu" aria-expanded={open}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <nav className="md:hidden bg-navy-light px-4 pb-4 flex flex-col gap-3" aria-label="Mobile">
          {links.map(l => <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</Link>)}
          <Link href="/login" onClick={() => setOpen(false)}>Login</Link>
          <Link href="/register" onClick={() => setOpen(false)} className="bg-teal px-4 py-2 rounded text-center font-semibold">Get Started</Link>
        </nav>
      )}
    </header>
  );
}
