import Link from "next/link";
import {
  ShieldCheck,
  Sparkles,
  MessageCircle,
  BookOpen,
  CreditCard,
  Database,
  Download,
  CalendarClock,
} from "lucide-react";
import { buildFounderContacts } from "@/lib/documents/brand";
import { summarizePublicKnowledge } from "@/lib/ai/assistant";
import { loadPublicAssistantContext } from "@/lib/ai/context";
import { AssistantChatPanel } from "@/components/AIChatbot";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "AI Assistant",
  description:
    "Ask our built-in assistant about Academic Support Platform services, founder profiles, written quotes, payment methods, appointments, app download, and academic integrity.",
};

export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const [ctx, sp] = await Promise.all([loadPublicAssistantContext(), searchParams]);
  const brandName = String(ctx.business?.name || "ACADEMIC SUPPORT PLATFORM").trim();
  const contacts = buildFounderContacts(ctx.founders, ctx.business);
  const stats = summarizePublicKnowledge(ctx);
  const initialPrompt = typeof sp?.q === "string" ? sp.q.slice(0, 600) : undefined;

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal">
            <Sparkles className="w-3.5 h-3.5 text-amber" />
            Built-in Customer Assistant
          </p>
          <h1 className="text-3xl md:text-4xl font-bold text-navy mt-1">
            Ask {brandName}
          </h1>
          <p className="text-slate-600 mt-2 max-w-2xl text-sm leading-relaxed">
            Get instant 24/7 answers powered directly by every public detail published by our
            co-founders — services, biographies, media &amp; links, written quotes, payment
            methods, appointments, FAQs, study guides, and policies.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {contacts
            .filter((f) => f.whatsappUrl)
            .map((f) => (
              <a
                key={f.key}
                href={f.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 bg-[#25D366] text-white text-xs font-bold px-3.5 py-2 rounded-full hover:bg-[#1eb85a]"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp {f.shortName}
              </a>
            ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2">
          <AssistantChatPanel
            mode="page"
            brandName={brandName}
            initialPrompt={initialPrompt}
          />
        </div>

        <aside className="space-y-4">
          <div className="border border-slate-200 rounded-2xl bg-white p-5 space-y-3">
            <h2 className="font-bold text-navy text-sm flex items-center gap-2">
              <Database className="w-4 h-4 text-teal" />
              Live Public Knowledge Connected
            </h2>
            <dl className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
                <dt className="text-slate-500">Active services</dt>
                <dd className="font-bold text-navy text-base mt-0.5">{stats.services}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
                <dt className="text-slate-500">Payment channels</dt>
                <dd className="font-bold text-navy text-base mt-0.5">{stats.paymentChannels}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
                <dt className="text-slate-500">Founder profiles</dt>
                <dd className="font-bold text-navy text-base mt-0.5">{stats.founders}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
                <dt className="text-slate-500">Links &amp; videos</dt>
                <dd className="font-bold text-navy text-base mt-0.5">
                  {stats.founderLinks + stats.founderVideos}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
                <dt className="text-slate-500">Published FAQs</dt>
                <dd className="font-bold text-navy text-base mt-0.5">{stats.faqs}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
                <dt className="text-slate-500">Guides &amp; policies</dt>
                <dd className="font-bold text-navy text-base mt-0.5">
                  {stats.resources + stats.policies}
                </dd>
              </div>
            </dl>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Automatically reflects every public update saved by the co-founders in real time.
            </p>
          </div>

          <div className="border border-slate-200 rounded-2xl bg-white p-5 space-y-3">
            <h2 className="font-bold text-navy text-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal" />
              Privacy &amp; Integrity
            </h2>
            <ul className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <li>
                • <strong>No third-party AI sharing:</strong> Runs inside our platform using only
                published public records.
              </li>
              <li>
                • <strong>No private account access:</strong> Cannot view student orders, invoices,
                enquiries, or internal emails.
              </li>
              <li>
                • <strong>Academic integrity first:</strong> Supports learning guidance only — never
                writes assessed work or bypasses detectors.
              </li>
            </ul>
          </div>

          <div className="border border-slate-200 rounded-2xl bg-slate-50 p-5 space-y-3">
            <h2 className="font-bold text-navy text-sm">Quick links</h2>
            <div className="flex flex-col gap-2 text-xs font-medium">
              <Link
                href="/services"
                className="inline-flex items-center gap-2 text-slate-700 hover:text-teal"
              >
                <BookOpen className="w-3.5 h-3.5 text-teal" />
                Browse active services →
              </Link>
              <Link
                href="/payments"
                className="inline-flex items-center gap-2 text-slate-700 hover:text-teal"
              >
                <CreditCard className="w-3.5 h-3.5 text-teal" />
                Accepted payment methods →
              </Link>
              <Link
                href="/dashboard/appointments"
                className="inline-flex items-center gap-2 text-slate-700 hover:text-teal"
              >
                <CalendarClock className="w-3.5 h-3.5 text-teal" />
                Book a 1-on-1 appointment →
              </Link>
              <Link
                href="/download"
                className="inline-flex items-center gap-2 text-slate-700 hover:text-teal"
              >
                <Download className="w-3.5 h-3.5 text-teal" />
                Download ASP App →
              </Link>
              <Link
                href="/founders"
                className="inline-flex items-center gap-2 text-slate-700 hover:text-teal"
              >
                Meet the founders →
              </Link>
              <Link
                href="/faq"
                className="inline-flex items-center gap-2 text-slate-700 hover:text-teal"
              >
                FAQs &amp; Help →
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 text-slate-700 hover:text-teal"
              >
                Online enquiry &amp; contacts →
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
