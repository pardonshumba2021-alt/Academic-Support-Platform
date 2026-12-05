import { publicConfig, whatsappLink, publishedPolicy } from "@/lib/management/public-config";
import ContactForm from "@/components/management/ContactForm";

export const metadata = { title: "Contact" };

export default async function Page() {
  const [c, notice] = await Promise.all([publicConfig(), publishedPolicy("privacy")]);
  const b = c.business;
  const wa = whatsappLink(b);
  const phoneHref = String(b.phone || "").replace(/[^\d+]/g, "");
  const contactName =
    String(b.legal_name || "").trim().toLowerCase() === "the partnership"
      ? b.name || "the partnership"
      : b.legal_name || b.name || "the partnership";

  return (
    <div className="mx-auto max-w-5xl px-4 py-14">
      <h1 className="text-3xl font-bold text-navy">Contact {contactName}</h1>
      <p className="text-slate-600 mt-4 public-copy">{b.target_markets}</p>
      <div className="grid md:grid-cols-3 gap-5 my-8">
        {b.public_email && (
          <a className="border rounded-xl p-6 text-teal break-all" href={`mailto:${b.public_email}`}>
            {b.public_email}
          </a>
        )}
        {phoneHref && (
          <a className="border rounded-xl p-6 text-teal" href={`tel:${phoneHref}`}>
            {b.phone}
          </a>
        )}
        {wa && (
          <a
            className="border rounded-xl p-6 text-teal"
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
          >
            WhatsApp
          </a>
        )}
      </div>
      {notice ? (
        <ContactForm policyId={notice.id || ""} />
      ) : (
        <p className="border rounded-xl p-6 text-slate-600">
          Please use the contact details above. The message form opens after the partnership
          publishes its privacy notice.
        </p>
      )}
    </div>
  );
}
