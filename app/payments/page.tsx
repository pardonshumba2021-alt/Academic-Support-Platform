import Link from "next/link";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import PaymentMethodsSection from "@/components/PaymentMethodsSection";

export const metadata = { title: "Payments & commercial terms" };

export default async function Page() {
  const c = await publicConfig();
  const brand = documentBrandFromConfig(c);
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
    <div className="mx-auto max-w-6xl px-4 py-14">
      <h1 className="text-3xl md:text-4xl font-bold text-navy">
        Payments &amp; commercial terms
      </h1>
      <p className="text-slate-600 mt-4 max-w-3xl">
        Obtain a written quote and an issued invoice before making payment. This website supports
        manual payment verification across the channels below rather than an unapproved automated
        checkout. Always verify payment details directly with the partnership.
      </p>

      <PaymentMethodsSection brand={brand} />

      <h2 className="text-2xl font-bold text-navy mt-12">Commercial terms</h2>
      <div className="grid md:grid-cols-2 gap-5 mt-6">
        {rows.map(([t, b]) => (
          <section key={t} className="border rounded-xl p-6 bg-white">
            <h3 className="font-bold text-navy">{t}</h3>
            <p className="public-copy text-slate-600 mt-2 text-sm">{b}</p>
          </section>
        ))}
      </div>
      <p className="text-sm text-slate-500 mt-7">
        Never share a PIN, password, OTP, or full card details with staff. Official printable
        receipts with our platform logo{brand.address ? ` and business address (${brand.address})` : ""} are
        issued after manual payment verification.
      </p>
      <div className="flex flex-wrap gap-4 items-center mt-7">
        <Link
          href="/dashboard/invoices"
          className="inline-flex items-center gap-2 bg-teal text-white font-semibold px-5 py-2.5 rounded-full hover:bg-teal-dark transition text-sm"
        >
          Already paid? Submit proof of payment →
        </Link>
        <Link className="text-teal font-semibold underline text-sm" href="/contact">
          Contact the partnership →
        </Link>
      </div>
    </div>
  );
}
