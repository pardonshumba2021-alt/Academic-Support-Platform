import Link from "next/link";
import {
  Search,
  Mail,
  Phone,
  MessageCircle,
  Sparkles,
  Smartphone,
  Download,
  ArrowRight,
  ShieldCheck,
  BookOpen,
  FileText,
  CalendarClock,
  CheckCircle2,
  MapPin,
  PlayCircle,
  ExternalLink,
  Bot,
} from "lucide-react";
import { publicRates, rateLabel } from "@/lib/management/pricing";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import { createClient } from "@/lib/supabase/server";
import ServiceCard from "@/components/ServiceCard";
import ServiceDepositNotice from "@/components/ServiceDepositNotice";
import PaymentMethodsSection from "@/components/PaymentMethodsSection";
import { FounderAvatar } from "@/components/FounderMediaViewer";
import { InstallAppButton } from "@/components/pwa/InstallAppProvider";

const QUICK_TOPICS = [
  { label: "Tutoring", query: "Tutoring" },
  { label: "Research & Methodology", query: "Research" },
  { label: "Statistics & SPSS / Python", query: "SPSS" },
  { label: "Proofreading & Editing", query: "Proofreading" },
  { label: "Referencing & Citations", query: "Referencing" },
  { label: "O / A Level Projects", query: "Level" },
];

const ASSISTANT_QUICK_QUESTIONS = [
  "What services do you offer?",
  "Tell me about the founders",
  "How do I get a written quote?",
  "What payment methods do you accept?",
];

export default async function Home() {
  const [rates, c, supabase] = await Promise.all([
    publicRates(),
    publicConfig(),
    createClient(),
  ]);
  const h = c.homepage;
  const b = c.business;
  const commercial = c.commercial;

  const { data: rawServices, error } = await supabase
    .from("services")
    .select("*")
    .eq("is_active", true)
    .order("sort_order")
    .order("title");

  // Deduplicate active services by normalized title so featured cards are 6 distinct offerings
  const uniqueServices: any[] = [];
  const seenTitles = new Set<string>();
  for (const s of rawServices || []) {
    const key = String(s.title || "")
      .trim()
      .toLowerCase()
      .replace(/instructions\b/, "instruction");
    if (key && !seenTitles.has(key)) {
      seenTitles.add(key);
      uniqueServices.push(s);
    }
  }
  const featuredServices = uniqueServices.slice(0, 6);

  const brand = documentBrandFromConfig(c);
  const contacts = brand.contacts;
  const currencies = brand.currencies
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const quoteDays = Number(commercial?.quote_validity_days) || 14;
  const legalHeading =
    String(b.legal_name || "").trim().toLowerCase() === "the partnership"
      ? b.name || "Academic Support Platform"
      : b.legal_name || b.name || "Academic Support Platform";

  const stepMeta = [
    {
      num: "01",
      icon: MessageCircle,
      title: h.step1_title || "Discuss",
      body: h.step1_body || "Tell us about your learning goals.",
      ctaLabel: "Send an enquiry",
      ctaHref: "/contact",
    },
    {
      num: "02",
      icon: FileText,
      title: h.step2_title || "Agree scope",
      body: h.step2_body || "Confirm the scope and terms in writing.",
      ctaLabel: "View payment options",
      ctaHref: "/payments",
    },
    {
      num: "03",
      icon: BookOpen,
      title: h.step3_title || "Learn",
      body: h.step3_body || "Receive support while remaining the author of your work.",
      ctaLabel: "Book a 1-on-1 session",
      ctaHref: "/dashboard/appointments",
    },
  ];

  return (
    <div>
      {/* ── HERO: Balanced 12-column executive layout ── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0A1E33] via-navy to-[#133857] text-white border-b border-white/10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(circle at 78% 24%, rgba(14, 124, 123, 0.42), transparent 46%), radial-gradient(circle at 15% 88%, rgba(242, 169, 0, 0.14), transparent 42%)",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 md:py-20 lg:py-24">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left primary message & disciplined CTAs */}
            <div className="lg:col-span-7">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-amber bg-amber/10 border border-amber/30 px-3 py-1 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-amber" aria-hidden="true" />
                {h.eyebrow || "Academic support"}
              </p>

              <h1 className="text-3xl sm:text-5xl lg:text-[3.35rem] font-bold leading-[1.1] tracking-tight mt-5 max-w-2xl">
                {h.headline}
              </h1>

              <p className="mt-5 text-base sm:text-lg text-white/80 max-w-xl leading-relaxed public-copy">
                {h.description}
              </p>

              <form
                action="/services"
                className="mt-8 flex items-center max-w-xl bg-white rounded-full p-1.5 shadow-lg ring-1 ring-white/20"
              >
                <label htmlFor="service-search" className="sr-only">
                  Search published services
                </label>
                <input
                  id="service-search"
                  name="q"
                  className="min-w-0 flex-1 px-4 py-2 text-sm sm:text-base text-slate-800 placeholder:text-slate-400 rounded-full outline-none bg-transparent"
                  placeholder="Search services (e.g. research, SPSS, tutoring, APA)..."
                />
                <button
                  type="submit"
                  className="bg-teal hover:bg-teal-dark text-white px-5 py-2.5 rounded-full inline-flex items-center gap-2 text-sm font-semibold transition-colors shrink-0"
                >
                  <Search className="w-4 h-4" aria-hidden="true" />
                  <span>Search</span>
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-3.5 mt-6">
                <Link
                  href="/services"
                  className="inline-flex items-center gap-2 bg-amber hover:bg-amber/90 text-navy px-6 py-3 rounded-full text-sm font-bold shadow-sm transition-colors"
                >
                  Browse services
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex items-center gap-2 border border-white/35 hover:border-white hover:bg-white/10 text-white px-6 py-3 rounded-full text-sm font-semibold transition-colors"
                >
                  Discuss your learning goals
                </Link>
                <a
                  href="#payment-methods"
                  className="text-sm font-medium text-white/75 hover:text-amber underline underline-offset-4 px-1 py-2 transition-colors"
                >
                  Payment methods
                </a>
              </div>

              <p className="inline-flex items-start gap-2 text-xs sm:text-sm text-white/65 max-w-xl mt-7 public-copy">
                <ShieldCheck className="w-4 h-4 text-amber shrink-0 mt-0.5" aria-hidden="true" />
                <span>{h.pricing_note}</span>
              </p>
            </div>

            {/* Right balanced factual overview card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-white/[0.06] border border-white/15 backdrop-blur-sm p-6 sm:p-7 shadow-2xl">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber">
                      Partnership Overview
                    </p>
                    <p className="text-sm font-semibold text-white mt-0.5">
                      Learn with confidence. Study with integrity.
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-teal/25 border border-teal/50 text-teal-light">
                    Verified Info
                  </span>
                </div>

                <dl className="mt-5 space-y-4 text-sm">
                  <div className="flex items-start gap-3">
                    <span className="w-8 h-8 rounded-lg bg-amber/15 text-amber flex items-center justify-center shrink-0 mt-0.5">
                      <BookOpen className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div>
                      <dt className="font-semibold text-white">Published support catalogue</dt>
                      <dd className="text-xs text-white/70 mt-0.5">
                        {uniqueServices.length > 0
                          ? `${uniqueServices.length} active guidance areas — tutoring, research, statistics & editing`
                          : "Tutoring, research guidance, statistics & editing"}
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="w-8 h-8 rounded-lg bg-teal/25 text-teal-light flex items-center justify-center shrink-0 mt-0.5">
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div>
                      <dt className="font-semibold text-white">Student-authored work only</dt>
                      <dd className="text-xs text-white/70 mt-0.5">
                        Ethical coaching, structured feedback &amp; referencing guidance — never ghostwriting.
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="w-8 h-8 rounded-lg bg-white/10 text-amber flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div>
                      <dt className="font-semibold text-white">Clear written quotations</dt>
                      <dd className="text-xs text-white/70 mt-0.5">
                        Valid for {quoteDays} days with manual invoice verification &amp; official receipts.
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="w-8 h-8 rounded-lg bg-white/10 text-teal-light flex items-center justify-center shrink-0 mt-0.5">
                      <CalendarClock className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div>
                      <dt className="font-semibold text-white">Direct co-founder leadership</dt>
                      <dd className="text-xs text-white/70 mt-0.5">
                        {contacts.map((f) => f.name).join(" & ")}
                      </dd>
                    </div>
                  </div>
                </dl>

                {currencies.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {currencies.map((cur) => (
                        <span
                          key={cur}
                          className="text-[11px] font-medium px-2 py-0.5 rounded bg-white/10 text-white/85"
                        >
                          {cur}
                        </span>
                      ))}
                    </div>
                    <a
                      href="#how-it-works"
                      className="text-xs font-semibold text-amber hover:underline whitespace-nowrap"
                    >
                      How it works →
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── TRUST BAR: Crisp 4-pillar summary strip ── */}
      <section className="bg-white border-b border-slate-200">
        <div className="mx-auto max-w-7xl px-4 py-5 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs sm:text-sm">
          {[
            "1-on-1 Coaching & Research Guidance",
            "Flexible Online Scheduling",
            "Manual Verified Payments & Receipts",
            "Strict Academic Integrity Standard",
          ].map((item) => (
            <div key={item} className="flex items-center gap-2 text-navy font-medium">
              <CheckCircle2 className="w-4 h-4 text-teal shrink-0" aria-hidden="true" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-teal">
              Simple 3-Step Process
            </p>
            <h2 className="text-2xl md:text-3xl font-bold text-navy mt-1">
              {h.how_title || "How it works"}
            </h2>
          </div>
          <Link
            href="/register"
            className="text-sm font-semibold text-teal hover:underline inline-flex items-center gap-1 shrink-0"
          >
            Create student account
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-6 mt-8">
          {stepMeta.map((step) => {
            const Icon = step.icon;
            return (
              <article
                key={step.num}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-teal/40 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-teal/10 text-teal">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold tracking-widest text-slate-400">
                      STEP {step.num}
                    </span>
                  </div>
                  <h3 className="font-bold text-lg text-navy mt-4">{step.title}</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed public-copy">
                    {step.body}
                  </p>
                </div>
                <div className="mt-5 pt-3 border-t border-slate-100">
                  <Link
                    href={step.ctaHref}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal hover:text-navy transition-colors"
                  >
                    {step.ctaLabel}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ── FEATURED SERVICES (Deduplicated 3×2 grid) ── */}
      <section className="bg-grey-light border-t border-slate-200 py-16">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-teal">
                Learning Support Catalogue
              </p>
              <h2 className="text-2xl md:text-3xl font-bold text-navy mt-1">
                {c.service_page.title}
              </h2>
              <p className="text-slate-600 mt-2.5 text-sm sm:text-base public-copy">
                {c.service_page.description}
              </p>
            </div>
            <Link
              href="/services"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:underline shrink-0"
            >
              View all {uniqueServices.length > 0 ? `${uniqueServices.length} ` : ""}services
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="flex flex-wrap gap-2 mt-6">
            {QUICK_TOPICS.map((t) => (
              <Link
                key={t.label}
                href={`/services?q=${encodeURIComponent(t.query)}`}
                className="text-xs font-medium px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-teal hover:text-teal transition-colors"
              >
                {t.label}
              </Link>
            ))}
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mt-7">
            {featuredServices.map((s: any) => (
              <ServiceCard
                key={s.id}
                service={{
                  ...s,
                  price_placeholder: rateLabel(rates, s.id) || s.price_placeholder,
                }}
              />
            ))}
          </div>

          {!featuredServices.length && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6 text-slate-600 text-sm">
              {error
                ? "The catalogue is temporarily unavailable. Contact us to discuss your enquiry."
                : "Contact us to discuss your learning goals and available support."}
            </div>
          )}

          <ServiceDepositNotice
            depositMode={c.commercial.deposit_mode}
            compact
            className="mt-7"
          />
        </div>
      </section>

      {/* ── PAYMENT METHODS (Symmetric 3×2 grid) ── */}
      <PaymentMethodsSection brand={brand} compact />

      {/* ── CO-FOUNDERS & PARTNERSHIP DETAILS ── */}
      <section className="bg-grey-light border-b border-slate-200 py-16">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-teal">
                Partnership Leadership
              </p>
              <h2 className="text-2xl md:text-3xl font-bold text-navy mt-1">
                Founded by — Talk to Us Directly
              </h2>
              <p className="text-sm text-slate-600 mt-1.5">
                Both co-founders are directly available to answer enquiries, discuss research
                goals, and confirm written quotes.
              </p>
            </div>
            <div className="flex flex-wrap gap-4 text-sm font-semibold">
              <Link href="/founders" className="text-navy hover:text-teal hover:underline">
                Full bios, videos &amp; links →
              </Link>
              <Link href="/contact" className="text-teal hover:underline">
                All contact details →
              </Link>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6 mt-8">
            {contacts.map((f) => {
              const hasLongBio = f.bio.length > 260;
              return (
                <article
                  key={f.key}
                  className="border border-slate-200 rounded-2xl p-6 sm:p-7 bg-white shadow-sm flex flex-col justify-between gap-5"
                >
                  <div>
                    <div className="flex items-start gap-4">
                      <FounderAvatar founder={f} size="md" />
                      <div className="min-w-0">
                        <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-teal/10 text-teal">
                          Co-Founder
                        </span>
                        <h3 className="font-bold text-xl text-navy leading-tight mt-1">
                          {f.name}
                        </h3>
                        {f.role && (
                          <p className="text-xs font-semibold text-teal mt-0.5">{f.role}</p>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 mt-4 leading-relaxed line-clamp-4 public-copy">
                      {f.bio || "Co-Founder — full biography pending owner update."}
                    </p>
                    {hasLongBio && (
                      <Link
                        href="/founders"
                        className="inline-block text-xs font-semibold text-teal hover:underline mt-1.5"
                      >
                        Read full biography →
                      </Link>
                    )}

                    {(f.videos.length > 0 || f.links.length > 0) && (
                      <div className="flex flex-wrap gap-2 mt-4">
                        {f.videos.length > 0 && (
                          <Link
                            href="/founders"
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-navy bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-full transition-colors"
                          >
                            <PlayCircle className="w-3.5 h-3.5 text-teal" aria-hidden="true" />
                            {f.videos.length === 1
                              ? `Video: ${f.videos[0].title || "Watch intro"}`
                              : `${f.videos.length} featured videos`}
                          </Link>
                        )}
                        {f.links.slice(0, 2).map((lnk, idx) => (
                          <a
                            key={`${lnk.url}-${idx}`}
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal bg-teal/5 border border-teal/20 hover:bg-teal hover:text-white px-2.5 py-1 rounded-full transition-colors"
                          >
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            {lnk.label}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
                    <div className="space-y-1 min-w-0">
                      {f.email && (
                        <a
                          href={`mailto:${f.email}`}
                          className="flex items-center gap-1.5 hover:text-teal break-all"
                        >
                          <Mail className="w-3.5 h-3.5 text-teal shrink-0" aria-hidden="true" />
                          <span>{f.email}</span>
                        </a>
                      )}
                      {f.phoneHref && (
                        <a
                          href={`tel:${f.phoneHref}`}
                          className="flex items-center gap-1.5 hover:text-teal"
                        >
                          <Phone className="w-3.5 h-3.5 text-teal shrink-0" aria-hidden="true" />
                          <span>{f.phone}</span>
                        </a>
                      )}
                    </div>
                    {f.whatsappUrl && (
                      <a
                        href={f.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 bg-[#25D366] text-white font-bold px-4 py-2 rounded-full hover:bg-[#1eb85a] transition-colors shrink-0"
                      >
                        <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        WhatsApp {f.shortName}
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Partnership summary bar */}
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-1.5 max-w-2xl">
              <h3 className="font-bold text-base text-navy">{legalHeading}</h3>
              <p className="text-sm text-slate-600">
                Business structure: {b.structure}.
                {String(b.target_markets || "").trim()
                  ? ` ${String(b.target_markets).trim()}`
                  : ""}
              </p>
              {brand.address && (
                <p className="inline-flex items-start gap-1.5 text-xs sm:text-sm text-slate-700 pt-0.5">
                  <MapPin className="w-4 h-4 text-teal shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="text-navy">Address:</strong> {brand.address}
                  </span>
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <Link
                href="/contact"
                className="inline-flex items-center gap-1.5 bg-navy text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-full hover:bg-teal transition-colors"
              >
                Send an online enquiry
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/dashboard/appointments"
                className="inline-flex items-center gap-1.5 border border-navy/25 text-navy text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-full hover:border-teal hover:text-teal transition-colors"
              >
                <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                Request appointment
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── TOOLS & APP ACCESS (Placed neatly below the fold) ── */}
      <section className="mx-auto max-w-7xl px-4 pt-16 pb-2">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-teal">
            Instant Support &amp; App Access
          </p>
          <h2 className="text-2xl md:text-3xl font-bold text-navy mt-1">
            Ask our assistant or install the app
          </h2>
        </div>

        <div className="grid lg:grid-cols-2 gap-6 mt-7">
          {/* AI Assistant card */}
          <div className="rounded-2xl bg-gradient-to-br from-[#0A1E33] to-navy text-white p-7 flex flex-col justify-between gap-6 border border-white/10 shadow-sm">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                24/7 Built-in AI Assistant
              </p>
              <h3 className="text-xl sm:text-2xl font-bold mt-2 flex items-center gap-2.5">
                <Bot className="w-6 h-6 text-amber shrink-0" aria-hidden="true" />
                Get instant answers anytime
              </h3>
              <p className="text-sm text-white/80 mt-2.5 leading-relaxed">
                Ask about our published services, founder profiles, written quotes, accepted
                payment methods, appointments, resources, or academic integrity standards —
                answered directly from our live public information.
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
                {ASSISTANT_QUICK_QUESTIONS.map((q) => (
                  <Link
                    key={q}
                    href={`/ai?q=${encodeURIComponent(q)}`}
                    className="text-xs bg-white/10 hover:bg-amber hover:text-navy text-white/90 border border-white/15 px-3 py-1.5 rounded-full transition-colors"
                  >
                    {q}
                  </Link>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/ai"
                className="inline-flex items-center gap-2 bg-amber text-navy font-bold px-5 py-3 rounded-full hover:bg-amber/90 transition-colors text-sm"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                Open AI Assistant
              </Link>
              <Link
                href="/faq"
                className="inline-flex items-center gap-1.5 border border-white/30 text-white font-semibold px-4 py-3 rounded-full hover:bg-white/10 transition-colors text-sm"
              >
                Read FAQs
              </Link>
            </div>
          </div>

          {/* Download App card */}
          <div className="rounded-2xl bg-gradient-to-br from-navy to-[#12384f] text-white p-7 flex flex-col justify-between gap-6 border border-white/10 shadow-sm">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber">
                <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                Android · iOS · Windows · macOS
              </p>
              <h3 className="text-xl sm:text-2xl font-bold mt-2">
                Download the Academic Support Platform App
              </h3>
              <p className="text-sm text-white/80 mt-2.5 leading-relaxed">
                Install ASP directly onto your phone, tablet, or computer for one-tap access to
                orders, appointments, multi-format file uploads &amp; downloads, and live
                notifications — no app-store fees required.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <InstallAppButton variant="hero" label="Install Now" />
              <Link
                href="/download"
                className="inline-flex items-center gap-2 bg-amber text-navy font-bold px-5 py-3 rounded-full hover:bg-amber/90 transition-colors text-sm"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                All Devices &amp; Guides
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
