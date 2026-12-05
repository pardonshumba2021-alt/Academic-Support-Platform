import Link from "next/link";
import { Search } from "lucide-react";
import { publicRates, rateLabel } from "@/lib/management/pricing";
import { publicConfig, whatsappLink } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import { createClient } from "@/lib/supabase/server";
import ServiceCard from "@/components/ServiceCard";
import PaymentMethodsSection from "@/components/PaymentMethodsSection";

export default async function Home() {
  const [rates, c, supabase] = await Promise.all([
    publicRates(),
    publicConfig(),
    createClient(),
  ]);
  const h = c.homepage;
  const b = c.business;
  const { data: services, error } = await supabase
    .from("services")
    .select("*")
    .eq("is_active", true)
    .order("sort_order")
    .limit(6);
  const wa = whatsappLink(b);
  const brand = documentBrandFromConfig(c);
  const legalHeading =
    String(b.legal_name || "").trim().toLowerCase() === "the partnership"
      ? b.name || "Academic Support Platform"
      : b.legal_name || b.name || "Academic Support Platform";

  return (
    <div>
      <section className="bg-gradient-to-br from-navy to-navy-light text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 md:py-24">
          <p className="text-amber font-semibold tracking-wide text-sm">{h.eyebrow}</p>
          <h1 className="text-4xl md:text-6xl font-bold leading-tight mt-4 max-w-4xl">
            {h.headline}
          </h1>
          <p className="mt-5 text-lg text-white/80 max-w-2xl public-copy">{h.description}</p>
          <form action="/services" className="mt-8 flex max-w-xl bg-white rounded-full p-1.5">
            <label htmlFor="service-search" className="sr-only">
              Search published services
            </label>
            <input
              id="service-search"
              name="q"
              className="min-w-0 flex-1 px-4 text-slate-800 rounded-full outline-none"
              placeholder="What do you need help with?"
            />
            <button className="bg-teal text-white px-5 py-2.5 rounded-full flex items-center gap-2 font-semibold">
              <Search size={15} />
              Search
            </button>
          </form>
          <div className="flex flex-wrap gap-3 mt-6">
            <Link href="/services" className="bg-amber text-navy px-5 py-3 rounded-full font-bold">
              Browse services
            </Link>
            <Link href="/contact" className="border border-white/40 px-5 py-3 rounded-full">
              Discuss your learning goals
            </Link>
            <a href="#payment-methods" className="border border-white/40 px-5 py-3 rounded-full">
              Payment methods
            </a>
            {wa && (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="border border-white/40 px-5 py-3 rounded-full"
              >
                WhatsApp
              </a>
            )}
          </div>
          <p className="text-sm text-white/70 max-w-3xl mt-8 public-copy">{h.pricing_note}</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14">
        <h2 className="text-2xl font-bold text-navy">{h.how_title}</h2>
        <div className="grid md:grid-cols-3 gap-6 mt-6">
          {[1, 2, 3].map((i) => (
            <article key={i} className="border rounded-xl p-6">
              <span className="text-teal font-bold">0{i}</span>
              <h3 className="font-bold mt-3">{h[`step${i}_title`]}</h3>
              <p className="text-sm text-slate-600 mt-3 public-copy">{h[`step${i}_body`]}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-grey-light py-14">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex justify-between items-center gap-4">
            <h2 className="text-2xl font-bold text-navy">{c.service_page.title}</h2>
            <Link href="/services" className="text-teal font-medium shrink-0">
              View catalogue →
            </Link>
          </div>
          <p className="text-slate-600 mt-4 max-w-3xl public-copy">{c.service_page.description}</p>
          <div className="grid md:grid-cols-3 gap-6 mt-8">
            {(services || []).map((s: any) => (
              <ServiceCard
                key={s.id}
                service={{ ...s, price_placeholder: rateLabel(rates, s.id) || s.price_placeholder }}
              />
            ))}
          </div>
          {!services?.length && (
            <p className="mt-6 text-slate-600">
              {error
                ? "The catalogue is temporarily unavailable. Contact us to discuss your enquiry."
                : "Contact us to discuss your learning goals and available support."}
            </p>
          )}
        </div>
      </section>

      <PaymentMethodsSection brand={brand} compact />

      <section className="mx-auto max-w-7xl px-4 py-14">
        <h2 className="text-2xl font-bold text-navy">Founded by</h2>
        <div className="grid md:grid-cols-2 gap-6 mt-6">
          {["pardon", "tatenda"].map((k) => {
            const bio = String(c.founders[`${k}_bio`] || "").trim();
            return (
              <article className="border rounded-xl p-6" key={k}>
                <h3 className="font-bold text-lg text-navy">{c.founders[`${k}_name`]}</h3>
                <p className="text-sm text-slate-600 mt-3 public-copy">
                  {bio || "Co-Founder — biography pending owner update."}
                </p>
              </article>
            );
          })}
        </div>
        <div className="mt-12 border rounded-xl p-6">
          <h2 className="font-bold text-navy">{legalHeading}</h2>
          <p className="text-slate-600 mt-3">
            Business structure: {b.structure}. {b.target_markets}
          </p>
          <Link className="text-teal inline-block mt-4 underline" href="/contact">
            Contact the partnership →
          </Link>
        </div>
      </section>
    </div>
  );
}
