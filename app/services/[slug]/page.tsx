import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { notFound } from "next/navigation";
export default async function ServiceDetail({ params }: { params: { slug: string } }) {
  const supabase = createClient();
  const { data: s } = await supabase.from("services").select("*").eq("slug", params.slug).single();
  if (!s) notFound();
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <p className="text-teal font-semibold text-sm">{s.category}</p>
      <h1 className="text-3xl font-bold text-navy mt-1">{s.title}</h1>
      <div className="grid md:grid-cols-2 gap-8 mt-8">
        <div className="space-y-6">
          <section><h2 className="font-bold">Learning Purpose</h2><p className="text-slate-700 text-sm mt-1">{s.learning_purpose}</p></section>
          <section><h2 className="font-bold">Inclusions</h2><p className="text-slate-700 text-sm mt-1">{s.inclusions}</p></section>
          <section><h2 className="font-bold">Exclusions</h2><p className="text-slate-700 text-sm mt-1">{s.exclusions}</p></section>
          <section><h2 className="font-bold">Student Responsibilities</h2><p className="text-slate-700 text-sm mt-1">You remain the author of your work. Check your institution's rules on tutoring/editing. We will never write assessed work for submission.</p></section>
        </div>
        <aside className="bg-grey-light rounded-xl p-6 h-fit">
          <p><b>Format:</b> {s.format}</p><p className="mt-2"><b>Prerequisites:</b> {s.prerequisites}</p>
          <p className="mt-2"><b>Turnaround:</b> {s.turnaround_placeholder}</p>
          <p className="mt-2"><b>Price:</b> {s.price_placeholder} {s.currency}</p>
          <p className="text-xs text-slate-500 mt-2">Final quote after staff review. No grades/detector outcomes promised.</p>
          <Link href="/dashboard/orders/new" className="block text-center mt-4 bg-teal text-white py-3 rounded font-bold">Start Enquiry →</Link>
          <Link href="/integrity-policy" className="block text-center mt-2 text-teal text-sm underline">Integrity Policy</Link>
        </aside>
      </div>
    </div>
  );
}
