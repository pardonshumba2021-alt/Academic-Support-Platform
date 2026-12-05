import Link from "next/link";
import { ShieldCheck, LockKeyhole } from "lucide-react";

export const metadata = { title: "AI assistance — not enabled" };

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <LockKeyhole className="w-9 h-9 text-teal" />
      <h1 className="text-3xl font-bold text-navy mt-4">AI assistance is not enabled.</h1>
      <p className="mt-5 text-slate-600 leading-relaxed">
        No third-party AI provider is connected by this release. The owners must approve scope,
        provider terms, retention, processing region, consent, costs, and escalation rules before
        any personal data or documents are processed.
      </p>
      <div className="border rounded-xl p-6 mt-7">
        <h2 className="font-bold flex items-center gap-2">
          <ShieldCheck className="w-5 h-5" />
          Learning support, not substitution
        </h2>
        <p className="text-sm text-slate-600 mt-3">
          Any future assistant must preserve student authorship. It must not complete assessed
          submissions, fabricate citations or data, expose private records, make academic
          decisions, or help evade integrity systems.
        </p>
      </div>
      <Link href="/integrity-policy" className="inline-block mt-6 text-teal underline">
        Read the academic integrity policy
      </Link>
    </div>
  );
}
