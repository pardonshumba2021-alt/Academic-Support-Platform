import Link from "next/link";
export const metadata = { title: "FAQs & Help Centre" };
export default function Page() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">FAQs & Help Centre</h1>
      <div className="prose mt-6 space-y-4 text-slate-700">
<p><b>What services do you offer?</b> Tutoring, research guidance, statistics instruction, academic writing instruction, proofreading within institutional rules, citation guidance, and study skills — final list [CONFIRM].</p>
<p><b>Will you write my assignment?</b> No. We never ghostwrite, fabricate data/citations, impersonate, or help evade detection. We support your learning and your authorship.</p>
<p><b>How much does it cost?</b> Prices come from approved pricing rules [PLACEHOLDER — OWNER TO CONFIRM]. Complex work is quoted after staff review.</p>
<p><b>How do I pay?</b> Payment methods (EcoCash, OneMoney, Innbucks, bank, card, PayPal) are disabled until verified [CONFIRM]. Manual reference verification only if approved.</p>
<p><b>How fast can you help?</b> Turnaround is never confirmed until staff accept your order.</p>
</div>
      <Link href="/" className="inline-block mt-8 bg-navy text-white px-5 py-2.5 rounded font-semibold">← Back Home</Link>
    </div>
  );
}
