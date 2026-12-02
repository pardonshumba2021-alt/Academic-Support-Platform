import Link from "next/link";
export const metadata = { title: "Contact Us" };
export default function Page() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">Contact Us</h1>
      <div className="prose mt-6 space-y-4 text-slate-700">
<p>Use the form below. We collect only what's needed, with spam controls and a privacy notice. Approved contact routes only — personal details are not published without founder confirmation.</p>
<form className="space-y-4 max-w-lg mt-6">
  <div><label htmlFor="name" className="font-semibold text-sm">Name</label><input id="name" required className="w-full border rounded px-3 py-2 mt-1" /></div>
  <div><label htmlFor="email" className="font-semibold text-sm">Email</label><input id="email" type="email" required className="w-full border rounded px-3 py-2 mt-1" /></div>
  <div><label htmlFor="subject" className="font-semibold text-sm">Subject</label><input id="subject" className="w-full border rounded px-3 py-2 mt-1" /></div>
  <div><label htmlFor="message" className="font-semibold text-sm">Message</label><textarea id="message" required rows={5} className="w-full border rounded px-3 py-2 mt-1" /></div>
  <p className="text-xs text-slate-500">By submitting you agree to our Privacy Notice. We will not share your data. [PLACEHOLDER — OWNER TO CONFIRM]</p>
  <button className="bg-teal text-white px-6 py-3 rounded font-bold">Send Message</button>
</form>
</div>
      <Link href="/" className="inline-block mt-8 bg-navy text-white px-5 py-2.5 rounded font-semibold">← Back Home</Link>
    </div>
  );
}
