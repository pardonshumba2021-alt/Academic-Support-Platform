import Link from "next/link";
export const metadata = { title: "Privacy Notice" };
export default function Page() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">Privacy Notice</h1>
      <div className="prose mt-6 space-y-4 text-slate-700">
<p>[PLACEHOLDER — OWNER TO CONFIRM] — Final privacy notice requires legal review for Zimbabwean and target-market requirements. No compliance is claimed until verified.</p>
<p>We collect only what's needed for your enquiry/order, with consent records, purpose limitation, and access/correction/export/deletion workflows. Files are stored privately, scanned, and deleted per retention policy.</p>
</div>
      <Link href="/" className="inline-block mt-8 bg-navy text-white px-5 py-2.5 rounded font-semibold">← Back Home</Link>
    </div>
  );
}
