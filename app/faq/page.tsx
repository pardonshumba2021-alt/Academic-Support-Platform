import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "FAQs & Help" };

export default async function Page() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("faqs")
    .select("id,question,answer")
    .eq("is_active", true)
    .order("sort_order");

  return (
    <div className="mx-auto max-w-4xl px-4 py-14">
      <h1 className="text-3xl font-bold text-navy">FAQs &amp; help</h1>
      <div className="space-y-4 mt-8">
        {(data || []).map((q) => (
          <details className="border rounded-xl p-5" key={q.id}>
            <summary className="font-semibold cursor-pointer">{q.question}</summary>
            <p className="public-copy text-slate-600 mt-4">{q.answer}</p>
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
    </div>
  );
}
