import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "FAQs & Help" };

function cleanPublicAnswer(raw: string | null | undefined): string {
  return String(raw || "")
    .replace(/\s*\[(?:PLACEHOLDER|CONFIRM)[^\]]*\]/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:])/g, "$1")
    .trim();
}

export default async function Page() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("faqs")
    .select("id,question,answer")
    .eq("is_active", true)
    .order("sort_order");

  return (
    <div className="mx-auto max-w-4xl px-4 py-14">
      <p className="text-xs font-bold uppercase tracking-wider text-teal">Customer Help</p>
      <h1 className="text-3xl font-bold text-navy mt-1">FAQs &amp; help</h1>
      <p className="text-slate-600 mt-2">
        Answers to common questions about our services, written quotes, manual payments, and
        academic integrity standards.
      </p>
      <div className="space-y-4 mt-8">
        {(data || []).map((q) => (
          <details className="border border-slate-200 rounded-xl p-5 bg-white" key={q.id}>
            <summary className="font-semibold text-navy cursor-pointer">{q.question}</summary>
            <p className="public-copy text-slate-600 mt-4 leading-relaxed">
              {cleanPublicAnswer(q.answer)}
            </p>
          </details>
        ))}
        {!data?.length && (
          <p className="text-slate-600">
            {error
              ? "Help content is temporarily unavailable."
              : "Questions and answers will appear here when published."}{" "}
            <Link href="/contact" className="text-teal underline">
              Contact us
            </Link>{" "}
            for assistance.
          </p>
        )}
      </div>
      <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-bold text-navy">Still have a question?</h2>
          <p className="text-sm text-slate-600 mt-1">
            Ask our 24/7 built-in AI assistant or message either co-founder directly.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Link
            href="/ai"
            className="text-xs sm:text-sm font-semibold bg-navy text-white px-4 py-2.5 rounded-full hover:bg-teal transition-colors"
          >
            Open AI Assistant
          </Link>
          <Link
            href="/contact"
            className="text-xs sm:text-sm font-semibold border border-slate-300 bg-white text-navy px-4 py-2.5 rounded-full hover:border-teal hover:text-teal transition-colors"
          >
            Contact Us →
          </Link>
        </div>
      </div>
    </div>
  );
}
