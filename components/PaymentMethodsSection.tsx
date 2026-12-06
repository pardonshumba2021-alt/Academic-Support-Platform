"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Landmark,
  Smartphone,
  Copy,
  Check,
  ShieldCheck,
  MessageCircle,
  Mail,
  ArrowRight,
} from "lucide-react";
import {
  uniqueEmails,
  whatsappHrefFor,
  type DocumentBrand,
} from "@/lib/documents/brand";

export default function PaymentMethodsSection({
  brand,
  compact = false,
}: {
  brand: DocumentBrand;
  compact?: boolean;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const proofMsg = `Hello ${brand.name}, I would like to confirm payment details / share proof of payment for my invoice.`;
  const founderWaLinks = (brand.contacts || [])
    .filter((c) => c.whatsapp)
    .map((c) => ({
      key: c.key,
      label: `WhatsApp ${c.shortName}`,
      href: whatsappHrefFor(c.whatsapp, proofMsg),
    }));
  const fallbackWaHref = brand.whatsapp ? whatsappHrefFor(brand.whatsapp, proofMsg) : null;
  const allEmails = uniqueEmails(brand.contacts || [], brand.email);
  const mailHref = allEmails.length
    ? `mailto:${allEmails.map((e) => encodeURIComponent(e)).join(",")}?subject=${encodeURIComponent(
        `Payment details / Proof of payment — ${brand.name}`,
      )}`
    : null;

  const currencyTags = brand.currencies
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  async function copyAccount(id: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      // Clipboard blocked on insecure context
    }
  }

  return (
    <section
      id="payment-methods"
      className={compact ? "py-14 bg-white border-t border-b border-slate-200" : "my-8"}
    >
      <div className={compact ? "mx-auto max-w-7xl px-4" : ""}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-wider text-teal">
              Easy &amp; Transparent Payments
            </p>
            <h2 className="text-2xl md:text-3xl font-bold text-navy mt-1">
              {brand.paymentHeadline}
            </h2>
            <p className="text-slate-600 mt-3 public-copy">{brand.paymentIntro}</p>
          </div>
          {compact && (
            <Link
              href="/payments"
              className="text-teal font-semibold inline-flex items-center gap-1 shrink-0 hover:underline"
            >
              Full payment terms <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>

        {currencyTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mt-5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Accepted currencies:
            </span>
            {currencyTags.map((cur) => (
              <span
                key={cur}
                className="text-xs font-semibold px-2.5 py-1 rounded-full bg-navy/5 text-navy border border-navy/15"
              >
                {cur}
              </span>
            ))}
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-7">
          {brand.paymentChannels.map((ch) => {
            const Icon = ch.category === "bank" ? Landmark : Smartphone;
            const hasAcct = Boolean(ch.account);
            const copied = copiedId === ch.id;
            return (
              <article
                key={ch.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 flex flex-col justify-between shadow-sm hover:border-teal/50 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-navy text-amber shrink-0">
                      <Icon className="w-5 h-5" aria-hidden />
                    </span>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-teal/10 text-teal-dark border border-teal/20">
                      {ch.currency}
                    </span>
                  </div>
                  <h3 className="font-bold text-navy text-base mt-4">{ch.name}</h3>
                  <p className="text-xs text-slate-600 mt-1">{ch.subtitle}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200">
                  {hasAcct ? (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          Account / Wallet Number
                        </span>
                        <span className="font-mono font-bold text-sm text-navy break-all">
                          {ch.account}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyAccount(ch.id, ch.account)}
                        className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-navy hover:bg-slate-100"
                        aria-label={`Copy ${ch.name} number`}
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-teal" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-700">
                        Confirmed on your written invoice
                      </span>
                      <Link
                        href="/contact"
                        className="text-xs font-semibold text-teal hover:underline shrink-0"
                      >
                        Request →
                      </Link>
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {/* Balanced 6th card so the 3-column desktop grid has symmetric rows */}
          <article className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-5 flex flex-col justify-between hover:border-teal/50 transition-colors">
            <div>
              <div className="flex items-start justify-between gap-3">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-teal/10 text-teal shrink-0">
                  <Landmark className="w-5 h-5" aria-hidden />
                </span>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-200/80 text-slate-700">
                  On request
                </span>
              </div>
              <h3 className="font-bold text-navy text-base mt-4">
                International &amp; Other Transfers
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {brand.otherMethods ||
                  "International bank transfers and other approved arrangements can be quoted on request."}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">
                Agreed before invoice issue
              </span>
              <Link
                href="/contact"
                className="text-xs font-semibold text-teal hover:underline shrink-0"
              >
                Enquire →
              </Link>
            </div>
          </article>
        </div>

        <div className="grid md:grid-cols-3 gap-4 mt-6">
          {[
            ["01", "Get a written quote", "Confirm scope, currency, and issued invoice number first."],
            [
              "02",
              "Pay via preferred channel",
              "Use your invoice number as the payment reference when transferring.",
            ],
            [
              "03",
              "Send proof for verification",
              "Share your transfer reference on WhatsApp or email to receive an official printable receipt.",
            ],
          ].map(([step, title, body]) => (
            <div key={step} className="rounded-xl bg-navy text-white p-4">
              <span className="text-amber font-bold text-xs tracking-wider">STEP {step}</span>
              <h3 className="font-bold text-sm mt-1">{title}</h3>
              <p className="text-xs text-white/80 mt-1">{body}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-xl border border-amber/50 bg-amber/10 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 max-w-2xl">
            <ShieldCheck className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden />
            <div className="text-xs text-slate-800 space-y-1">
              <p className="font-semibold">{brand.paymentInstructions}</p>
              <p className="text-slate-600">
                {brand.accountHolderNote}
                {brand.otherMethods ? ` ${brand.otherMethods}` : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {founderWaLinks.length > 0 ? (
              founderWaLinks.map((w) => (
                <a
                  key={w.key}
                  href={w.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 bg-[#25D366] text-white text-xs font-bold px-3.5 py-2 rounded-full hover:opacity-95"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Proof via {w.label}
                </a>
              ))
            ) : (
              fallbackWaHref && (
                <a
                  href={fallbackWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 bg-[#25D366] text-white text-xs font-bold px-3.5 py-2 rounded-full hover:opacity-95"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Send proof via WhatsApp
                </a>
              )
            )}
            {mailHref && (
              <a
                href={mailHref}
                className="inline-flex items-center gap-1.5 bg-navy text-white text-xs font-bold px-3.5 py-2 rounded-full hover:opacity-95"
              >
                <Mail className="w-3.5 h-3.5" />
                Email proof {allEmails.length > 1 ? "(both founders)" : ""}
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
