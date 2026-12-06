import Link from "next/link";
import { Search, Mail, Phone, MessageCircle, Sparkles, Smartphone, Download } from "lucide-react";
import { publicRates, rateLabel } from "@/lib/management/pricing";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import { createClient } from "@/lib/supabase/server";
import ServiceCard from "@/components/ServiceCard";
import PaymentMethodsSection from "@/components/PaymentMethodsSection";
import { FounderAvatar } from "@/components/FounderMediaViewer";
import { InstallAppButton } from "@/components/pwa/InstallAppProvider";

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
  const brand = documentBrandFromConfig(c);
  const contacts = brand.contacts;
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
            <Link
              href="/ai"
              className="border border-amber/70 bg-amber/15 text-amber px-5 py-3 rounded-full font-semibold inline-flex items-center gap-1.5 hover:bg-amber hover:text-navy transition"
            >
              <Sparkles size={15} />
              Ask AI Assistant
            </Link>
            <InstallAppButton variant="hero" label="Download App" />
            <Link href="/contact" className="border border-white/40 px-5 py-3 rounded-full">
              Discuss your learning goals
            </Link>
            <a href="#payment-methods" className="border border-white/40 px-5 py-3 rounded-full">
              Payment methods
            </a>
            {contacts
              .filter((f) => f.whatsappUrl)
              .map((f) => (
                <a
                  key={f.key}
                  href={f.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border border-[#25D366]/80 bg-[#25D366]/15 px-4 py-3 rounded-full inline-flex items-center gap-1.5 text-sm font-semibold hover:bg-[#25D366]/30"
                >
                  <MessageCircle size={15} />
                  WhatsApp {f.shortName}
                </a>
              ))}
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
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-navy">Founded by — Talk to Us Directly</h2>
            <p className="text-sm text-slate-600 mt-1">
              Both co-founders are available to answer enquiries and support students.
            </p>
          </div>
          <div className="flex flex-wrap gap-4 text-sm font-semibold">
            <Link href="/founders" className="text-navy hover:text-teal hover:underline">
              Bios, videos &amp; links →
            </Link>
            <Link href="/contact" className="text-teal hover:underline">
              All contact details →
            </Link>
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-6 mt-6">
          {contacts.map((f) => (
            <article className="border border-slate-200 rounded-2xl p-6 bg-white flex flex-col justify-between gap-4" key={f.key}>
              <div>
                <div className="flex items-start gap-3.5">
                  <FounderAvatar founder={f} size="sm" />
                  <div className="min-w-0">
                    <h3 className="font-bold text-lg text-navy leading-tight">{f.name}</h3>
                    {f.role && <p className="text-xs font-semibold text-teal mt-0.5">{f.role}</p>}
                  </div>
                </div>
                <p className="text-sm text-slate-600 mt-3 public-copy">
                  {f.bio || "Co-Founder — biography pending owner update."}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-700">
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {f.email && (
                    <a href={`mailto:${f.email}`} className="inline-flex items-center gap-1.5 hover:text-teal break-all">
                      <Mail className="w-3.5 h-3.5 text-teal shrink-0" />
                      {f.email}
                    </a>
                  )}
                  {f.phoneHref && (
                    <a href={`tel:${f.phoneHref}`} className="inline-flex items-center gap-1.5 hover:text-teal">
                      <Phone className="w-3.5 h-3.5 text-teal shrink-0" />
                      {f.phone}
                    </a>
                  )}
                </div>
                {f.whatsappUrl && (
                  <div>
                    <a
                      href={f.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 bg-[#25D366] text-white font-bold px-3.5 py-1.5 rounded-full hover:bg-[#1eb85a]"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp {f.shortName}
                    </a>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
        <div className="mt-12 border rounded-xl p-6">
          <h2 className="font-bold text-navy">{legalHeading}</h2>
          <p className="text-slate-600 mt-3">
            Business structure: {b.structure}. {b.target_markets}
          </p>
          {brand.address && (
            <p className="text-sm text-slate-700 mt-2">
              <strong className="text-navy">Address:</strong> {brand.address}
            </p>
          )}
          <Link className="text-teal inline-block mt-4 underline" href="/contact">
            Contact the partnership →
          </Link>
        </div>

        <div className="mt-8 rounded-2xl bg-gradient-to-r from-navy to-[#12384f] text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber">
              <Smartphone className="w-3.5 h-3.5" />
              Android · iOS · Windows · macOS
            </p>
            <h2 className="text-xl sm:text-2xl font-bold mt-1.5">
              Download the Academic Support Platform App
            </h2>
            <p className="text-sm text-white/80 mt-2">
              Install ASP straight onto your phone, tablet, or computer for instant one-tap access
              to orders, multi-format file uploads &amp; downloads, and live order notifications —
              no app-store fees required.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <InstallAppButton variant="hero" label="Install Now" />
            <Link
              href="/download"
              className="inline-flex items-center gap-2 bg-amber text-navy font-bold px-5 py-3 rounded-full hover:bg-amber/90 transition text-sm"
            >
              <Download className="w-4 h-4" />
              All Devices &amp; Guides
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
