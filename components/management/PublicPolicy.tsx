import Link from "next/link";
import { publicConfig, publishedPolicy } from "@/lib/management/public-config";
import { buildFounderContacts, uniqueEmails } from "@/lib/documents/brand";

export default async function PublicPolicy({ type, title }: { type: string; title: string }) {
  const [p, c] = await Promise.all([publishedPolicy(type), publicConfig()]);
  const emails = uniqueEmails(buildFounderContacts(c.founders, c.business), c.business.public_email);
  return (
    <div className="mx-auto max-w-4xl px-4 py-14">
      <h1 className="text-3xl font-bold text-navy">{p?.title || title}</h1>
      {p ? (
        <>
          <p className="text-sm text-slate-500 mt-4">
            Version {p.version} · Effective {p.effective_date || "on publication"}
          </p>
          <div className="public-copy text-slate-700 mt-8">{p.content}</div>
        </>
      ) : (
        <p className="mt-6 text-slate-600">
          No current document has been published. Please contact{" "}
          {emails.length ? emails.join(" or ") : "the partnership"} before sending personal
          information or entering an agreement.
        </p>
      )}
      <Link href="/contact" className="inline-block text-teal mt-8 underline">
        Contact the partnership →
      </Link>
    </div>
  );
}
