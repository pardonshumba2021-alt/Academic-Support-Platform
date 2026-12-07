import Link from "next/link";
import { Search, X } from "lucide-react";
import { publicRates, rateLabel } from "@/lib/management/pricing";
import { createClient } from "@/lib/supabase/server";
import ServiceCard from "@/components/ServiceCard";
import ServiceDepositNotice from "@/components/ServiceDepositNotice";
import { publicConfig } from "@/lib/management/public-config";

export const metadata = { title: "Services" };

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const search = (q || "").trim();
  const [rates, cfg, supabase] = await Promise.all([
    publicRates(),
    publicConfig(),
    createClient(),
  ]);
  const { data: rawServices } = await supabase
    .from("services")
    .select("*")
    .eq("is_active", true)
    .order("sort_order")
    .order("title");

  // Deduplicate exact and singular/plural duplicate titles (matching Home & AI Assistant)
  // while keeping every active slug directly accessible at /services/[slug].
  const allServices: any[] = [];
  const seen = new Set<string>();
  for (const s of rawServices || []) {
    const key = String(s.title || "")
      .trim()
      .toLowerCase()
      .replace(/s$/, "");
    if (key && !seen.has(key)) {
      seen.add(key);
      allServices.push(s);
    }
  }

  const terms = search
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const services =
    terms.length === 0
      ? allServices
      : allServices.filter((s) => {
          const haystack = [
            s.title,
            s.category,
            s.description,
            s.learning_purpose,
            s.inclusions,
            s.format,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return terms.every((t) => haystack.includes(t));
        });

  const categories = Array.from(
    new Set(allServices.map((s) => String(s.category || "").trim()).filter(Boolean)),
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <p className="text-xs font-bold uppercase tracking-wider text-teal">
        Learning Support Catalogue
      </p>
      <h1 className="text-3xl md:text-4xl font-bold text-navy mt-1">
        {cfg.service_page.title}
      </h1>
      <p className="text-slate-600 mt-2 max-w-3xl public-copy">{cfg.service_page.description}</p>

      <ServiceDepositNotice depositMode={cfg.commercial.deposit_mode} className="mt-6" />

      <form className="mt-6 flex items-center max-w-lg bg-white border border-slate-300 rounded-full p-1.5 shadow-sm focus-within:border-teal">
        <label htmlFor="catalogue-search" className="sr-only">
          Search services
        </label>
        <input
          id="catalogue-search"
          name="q"
          defaultValue={search}
          placeholder="Search by topic, tool, or skill (e.g. SPSS, APA, tutoring)..."
          className="min-w-0 flex-1 px-4 text-sm outline-none rounded-full bg-transparent text-slate-800"
        />
        {search && (
          <Link
            href="/services"
            aria-label="Clear search"
            className="p-2 text-slate-400 hover:text-navy"
          >
            <X className="w-4 h-4" />
          </Link>
        )}
        <button
          type="submit"
          className="bg-teal hover:bg-teal-dark text-white px-5 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
        >
          <Search className="w-3.5 h-3.5" aria-hidden="true" />
          Search
        </button>
      </form>

      {categories.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-5">
          <Link
            href="/services"
            className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
              !search
                ? "bg-navy text-white border-navy"
                : "bg-white text-slate-700 border-slate-200 hover:border-teal hover:text-teal"
            }`}
          >
            All ({allServices.length})
          </Link>
          {categories.map((cat) => {
            const active = search.toLowerCase() === cat.toLowerCase();
            return (
              <Link
                key={cat}
                href={`/services?q=${encodeURIComponent(cat)}`}
                className={`text-xs font-medium px-3 py-1.5 rounded-full border transition-colors ${
                  active
                    ? "bg-teal text-white border-teal"
                    : "bg-white text-slate-700 border-slate-200 hover:border-teal hover:text-teal"
                }`}
              >
                {cat}
              </Link>
            );
          })}
        </div>
      )}

      {search && (
        <p className="text-xs text-slate-500 mt-5">
          Showing <strong className="text-navy">{services.length}</strong>{" "}
          {services.length === 1 ? "service" : "services"} matching &ldquo;{search}&rdquo;.
        </p>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mt-7">
        {services.map((s: any) => (
          <ServiceCard
            key={s.id}
            service={{
              ...s,
              price_placeholder: rateLabel(rates, s.id) || s.price_placeholder,
            }}
          />
        ))}
      </div>

      {!services.length && (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-600">
          {search
            ? `No published services matched "${search}". Try a broader term or contact our co-founders directly to discuss your goals.`
            : "No published services are currently listed."}
          <div className="flex flex-wrap gap-3 mt-4">
            {search && (
              <Link
                href="/services"
                className="text-xs font-semibold text-navy border border-slate-300 bg-white px-4 py-2 rounded-full hover:border-teal"
              >
                Show all services
              </Link>
            )}
            <Link
              href="/contact"
              className="text-xs font-semibold text-white bg-teal px-4 py-2 rounded-full hover:bg-teal-dark"
            >
              Send an enquiry →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
