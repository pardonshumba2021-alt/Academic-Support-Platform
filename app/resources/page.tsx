import Link from "next/link";
export const metadata = { title: "Blog & Free Resources" };
export default function Page() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">Blog & Free Resources</h1>
      <div className="prose mt-6 space-y-4 text-slate-700">
<p>Free study-skills guides, referencing explainers, and statistics basics. Articles go through Draft → Review → Approval → Publishing workflow. No fake claims.</p>
</div>
      <Link href="/" className="inline-block mt-8 bg-navy text-white px-5 py-2.5 rounded font-semibold">← Back Home</Link>
    </div>
  );
}
