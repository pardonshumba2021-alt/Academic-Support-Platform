"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, ExternalLink } from "lucide-react";
import { WHATSAPP_LINK } from "@/lib/constants";
import type { FounderContact } from "@/lib/documents/brand";

export default function WhatsAppButton({
  href,
  contacts = [],
}: {
  href?: string;
  contacts?: FounderContact[];
}) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const waContacts = contacts.filter((c) => c.whatsappUrl);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  if (waContacts.length <= 1) {
    const singleHref = waContacts[0]?.whatsappUrl || href || WHATSAPP_LINK;
    return (
      <a
        href={singleHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="fixed z-50 flex items-center gap-2 bg-[#25D366] text-white pl-3 pr-4 py-3 rounded-full shadow-xl font-bold text-sm hover:bg-[#1eb85a]"
        style={{
          bottom: "calc(1rem + var(--asp-safe-bottom, 0px))",
          right: "calc(1rem + var(--asp-safe-right, 0px))",
          touchAction: "manipulation",
        }}
      >
        <MessageCircle className="w-6 h-6" /> WhatsApp Us
      </a>
    );
  }

  return (
    <div
      ref={boxRef}
      className="fixed z-50 flex flex-col items-end gap-2"
      style={{
        bottom: "calc(1rem + var(--asp-safe-bottom, 0px))",
        right: "calc(1rem + var(--asp-safe-right, 0px))",
      }}
    >
      {open && (
        <div
          role="dialog"
          aria-label="Choose a founder on WhatsApp"
          className="w-72 sm:w-80 rounded-2xl bg-white text-slate-800 shadow-2xl border border-slate-200 overflow-hidden"
        >
          <div className="bg-navy text-white px-4 py-3 flex items-center justify-between">
            <div>
              <p className="text-sm font-bold leading-tight">Chat with a Co-Founder</p>
              <p className="text-[11px] text-white/75 mt-0.5">
                Choose who you would like to message on WhatsApp
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp menu"
              className="p-1 rounded-full hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-2.5 space-y-2 bg-slate-50">
            {waContacts.map((c) => (
              <a
                key={c.key}
                href={c.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-white border border-slate-200 hover:border-[#25D366] hover:shadow-sm transition"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm text-navy truncate">{c.name}</p>
                  <p className="text-[11px] text-slate-600 truncate">{c.role}</p>
                  <p className="text-[11px] font-medium text-teal mt-0.5">{c.phone}</p>
                </div>
                <span className="shrink-0 w-9 h-9 rounded-full bg-[#25D366] text-white flex items-center justify-center">
                  <ExternalLink className="w-4 h-4" />
                </span>
              </a>
            ))}
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Chat on WhatsApp with Pardon or Tatenda"
        className="flex items-center gap-2 bg-[#25D366] text-white pl-3.5 pr-4 py-3 rounded-full shadow-xl font-bold text-sm hover:bg-[#1eb85a]"
      >
        {open ? <X className="w-5 h-5" /> : <MessageCircle className="w-6 h-6" />}
        WhatsApp Us
      </button>
    </div>
  );
}
