import Link from "next/link";
import { publicConfig } from "@/lib/management/public-config";

export const metadata = { title: "Payments & commercial terms" };

export default async function Page() {
  const c = await publicConfig();
  const depositMode = String(c.commercial.deposit_mode || "").trim();
  const depositCopy =
    depositMode.toLowerCase() === "none"
      ? "No standard deposit requirement."
      : depositMode || "Deposits, if any, are stated in the individual quote.";

  const rows: [string, string][] = [
    ["Quote validity", `${c.commercial.quote_validity_days} days unless the quote states otherwise.`],
    ["Deposits", depositCopy],
    ["Turnaround", String(c.commercial.turnaround_rule || "Agree timing in the written quote.")],
    [
      "Refund review",
      String(c.commercial.refund_rule || "Refund terms must be confirmed in the written agreement."),
    ],
    [
      "Revisions",
      String(c.commercial.revision_rule || "Agree any revision scope in the written quote."),
    ],
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-14">
      <h1 className="text-3xl font-bold text-navy">Payments &amp; commercial terms</h1>
      <p className="text-slate-600 mt-5">
        Obtain a written quote and an issued invoice before making payment. This website does not
        currently provide a connected online checkout. Verify any payment instructions directly with
        the partnership using its published contact details.
      </p>
      <div className="space-y-5 mt-8">
        {rows.map(([t, b]) => (
          <section key={t} className="border rounded-xl p-6">
            <h2 className="font-bold text-navy">{t}</h2>
            <p className="public-copy text-slate-600 mt-3">{b}</p>
          </section>
        ))}
      </div>
      <p className="text-sm text-slate-500 mt-7">
        Never share a PIN, password, OTP, or full card details with staff. Recording a provider as
        reviewed in the owner workspace does not activate checkout.
      </p>
      <Link href="/contact" className="inline-block text-teal mt-7 underline">
        Contact the partnership →
      </Link>
    </div>
  );
}
