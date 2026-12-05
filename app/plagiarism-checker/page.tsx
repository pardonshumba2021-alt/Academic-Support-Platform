import Link from "next/link";
import { AlertTriangle, BookOpen } from "lucide-react";
import { publicConfig } from "@/lib/management/public-config";
import { buildFounderContacts } from "@/lib/documents/brand";

export const metadata = { title: "Plagiarism / Similarity Checker — Disabled" };

export default async function PlagiarismPage() {
  const c = await publicConfig();
  const waContacts = buildFounderContacts(c.founders, c.business).filter((f) => f.whatsappUrl);
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">Plagiarism / Similarity Checker</h1>
      <div className="bg-amber/10 border border-amber rounded-2xl p-6 mt-6">
        <AlertTriangle className="w-8 h-8 text-amber" />
        <p className="font-bold text-lg mt-2">
          Currently DISABLED — Pending Licensing &amp; Legal Review
        </p>
        <p className="text-sm text-slate-700 mt-2">
          We do <b>not</b> offer an automated plagiarism checker yet. We will only enable one with a{" "}
          <b>licensed provider</b> (or approved lawful design), after privacy, data-handling,
          storage, retention, and legal review. We never scrape or reverse-engineer Turnitin,
          Copyleaks, or any service without permission.
        </p>
        <p className="text-sm text-slate-700 mt-2">
          <b>Important:</b> Similarity scores do <b>not</b> determine plagiarism. A score is not
          proof of misconduct.
        </p>
      </div>
      <div className="border rounded-2xl p-6 mt-6 bg-white">
        <h2 className="font-bold text-navy flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-teal" /> What We Offer Instead — Manual Guidance
        </h2>
        <ul className="list-disc ml-6 mt-3 space-y-2 text-sm text-slate-700">
          <li>
            <b>Citation &amp; referencing guidance</b> — Harvard, APA, MLA, Chicago
          </li>
          <li>
            <b>Paraphrasing &amp; synthesis coaching</b> — learn to write in your own words
          </li>
          <li>
            <b>Draft feedback</b> — structure, argument, and clarity (within institutional rules)
          </li>
          <li>
            <b>Academic integrity coaching</b> — how to avoid accidental plagiarism
          </li>
        </ul>
        <p className="text-xs text-slate-500 mt-3">
          Before any document is sent to a future provider, we will disclose provider, purpose, data
          handling, storage location, retention, indexing/reuse, deletion rules, and terms — and
          obtain your consent.
        </p>
      </div>
      <div className="flex flex-wrap gap-3 mt-6">
        <Link
          href="/services/citation-referencing-guidance"
          className="bg-navy text-white px-5 py-2.5 rounded font-bold text-sm"
        >
          Citation Guidance Service →
        </Link>
        {waContacts.map((f) => (
          <a
            key={f.key}
            href={f.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-[#25D366] text-white px-5 py-2.5 rounded font-bold text-sm"
          >
            WhatsApp {f.shortName}
          </a>
        ))}
      </div>
    </div>
  );
}
