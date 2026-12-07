import { publicRates, rateLabel } from "@/lib/management/pricing";
import { DEFAULT_DEPOSIT_POLICY, publicConfig } from "@/lib/management/public-config";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function ServiceDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const [{ data: s }, rates, cfg] = await Promise.all([
    supabase
      .from("services")
      .select("*")
      .eq("slug", slug)
      .eq("is_active", true)
      .single(),
    publicRates(),
    publicConfig(),
  ]);
  if (!s) notFound();
  const rate = rateLabel(rates, s.id);
  const rawDeposit = String(cfg.commercial?.deposit_mode || "").trim();
  const depositNote =
    rawDeposit.toLowerCase() === "none" ? "" : rawDeposit || DEFAULT_DEPOSIT_POLICY;
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <p className="text-teal font-semibold text-sm">{s.category}</p>
      <h1 className="text-3xl font-bold text-navy mt-1">{s.title}</h1>
      <div className="grid md:grid-cols-2 gap-8 mt-8">
        <div className="space-y-6">
          <section><h2 className="font-bold">Learning Purpose</h2><p className="text-slate-700 text-sm mt-1 public-copy">{s.learning_purpose}</p></section>
          <section><h2 className="font-bold">Inclusions</h2><p className="text-slate-700 text-sm mt-1 public-copy">{s.inclusions}</p></section>
          <section><h2 className="font-bold">Exclusions</h2><p className="text-slate-700 text-sm mt-1 public-copy">{s.exclusions}</p></section>
          <section><h2 className="font-bold">Student Responsibilities</h2><p className="text-slate-700 text-sm mt-1">You remain the author of your work. Check your institution&apos;s rules on tutoring/editing. We will never write assessed work for submission.</p></section>
        </div>
        <aside className="bg-grey-light rounded-xl p-6 h-fit">
          <p><b>Format:</b> {s.format}</p>
          <p className="mt-2"><b>Prerequisites:</b> {s.prerequisites}</p>
          <p className="mt-2"><b>Turnaround:</b> {s.turnaround_placeholder && !s.turnaround_placeholder.includes("[PLACEHOLDER") ? s.turnaround_placeholder : "Agreed after scope review"}</p>
          <p className="mt-2"><b>Price:</b> {rate || (s.price_placeholder && !s.price_placeholder.includes("[PLACEHOLDER") ? s.price_placeholder : "Request a quote")}</p>
          {depositNote && (
            <div className="mt-3 rounded-lg border border-teal/25 bg-white p-3 text-xs text-slate-700 leading-relaxed">
              <p className="font-bold text-navy uppercase tracking-wider text-[10px]">
                Payment Terms
              </p>
              <p className="mt-1 public-copy">{depositNote}</p>
              <Link href="/payments" className="inline-block mt-1.5 text-teal font-semibold hover:underline">
                View payment channels →
              </Link>
            </div>
          )}
          <p className="text-xs text-slate-500 mt-3">Final quote after staff review. No grades/detector outcomes promised.</p>
          <Link href="/dashboard/orders/new" className="block text-center mt-4 bg-teal text-white py-3 rounded font-bold hover:bg-teal-dark transition-colors">Start Enquiry →</Link>
          <Link href="/integrity-policy" className="block text-center mt-2 text-teal text-sm underline">Integrity Policy</Link>
        </aside>
      </div>
    </div>
  );
}
