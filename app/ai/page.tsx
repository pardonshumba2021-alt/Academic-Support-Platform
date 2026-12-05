import Link from "next/link";
import { ShieldCheck, Sparkles, MessageCircle, BookOpen, CreditCard } from "lucide-react";
import { publicConfig } from "@/lib/management/public-config";
import { buildFounderContacts } from "@/lib/documents/brand";
import { AssistantChatPanel } from "@/components/AIChatbot";

export const metadata = {
  title: "AI Assistant",
  description:
    "Ask our built-in assistant about Academic Support Platform services, written quotes, payment methods, founders, and academic integrity.",
};

export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const [c, sp] = await Promise.all([publicConfig(), searchParams]);
  const brandName = String(c.business?.name || "ACADEMIC SUPPORT PLATFORM").trim();
  const contacts = buildFounderContacts(c.founders, c.business);
  const initialPrompt = typeof sp?.q === "string" ? sp.q.slice(0, 600) : undefined;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal">
            <Sparkles className="w-3.5 h-3.5 text-amber" />
            Built-in Customer Assistant
          </p>
          <h1 className="text-3xl md:text-4xl font-bold text-navy mt-1">
            Ask {brandName}
          </h1>
          <p className="text-slate-600 mt-2 max-w-2xl text-sm">
            Get instant 24/7 answers powered directly by our live published platform information —
            services, written quotes, accepted payment methods, FAQs, and co-founder contacts.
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
              <ShieldCheck className="w-4 h-4 text-teal" />
              Privacy &amp; Integrity
            </h2>
            <ul className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <li>
                • <strong>No third-party AI sharing:</strong> Runs inside our platform using only
                public published records.
              </li>
              <li>
                • <strong>No private account access:</strong> Cannot view student orders, invoices,
                or internal emails.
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
                Direct contact details →
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
