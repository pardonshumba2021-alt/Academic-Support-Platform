import Link from "next/link";
import { ArrowRight, ShieldCheck, Globe } from "lucide-react";
import type { Service } from "@/lib/types";

function cleanNote(raw: string | null | undefined, fallback: string): string {
  const s = String(raw || "").trim();
  if (!s || /\[PLACEHOLDER|\[CONFIRM/i.test(s)) return fallback;
  return s;
}

export default function ServiceCard({ service }: { service: Service }) {
  const hasExplicitRate =
    Boolean(service.price_placeholder) &&
    /^[A-Z]{3}\s+\d/.test(String(service.price_placeholder).trim());

  const rateText = hasExplicitRate
    ? String(service.price_placeholder).trim()
    : "Written quote after scope review";

  const summary = cleanNote(
    service.learning_purpose || service.description,
    "Guided learning support tailored to your academic goals.",
  );

  return (
    <article className="group flex flex-col justify-between h-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md hover:border-teal/45 transition-all">
      <div>
        {service.category && (
          <p className="text-[11px] font-bold text-teal uppercase tracking-wider">
            {service.category}
          </p>
        )}
        <h3 className="font-bold text-lg mt-1.5 text-navy leading-snug group-hover:text-teal transition-colors">
          {service.title}
        </h3>
        <p className="text-sm text-slate-600 mt-2.5 leading-relaxed line-clamp-3">{summary}</p>

        <div className="flex flex-wrap gap-2 mt-4 text-[11px] font-medium">
          {service.format && (
            <span className="inline-flex items-center gap-1 bg-teal-light text-teal-dark px-2.5 py-1 rounded-full">
              <Globe className="w-3 h-3" aria-hidden="true" />
              {service.format}
            </span>
          )}
          <span className="inline-flex items-center gap-1 bg-amber/15 text-amber-800 px-2.5 py-1 rounded-full">
            <ShieldCheck className="w-3 h-3" aria-hidden="true" />
            Student-authored only
          </span>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Pricing
          </span>
          <span className="block text-xs font-semibold text-navy truncate" title={rateText}>
            {rateText}
          </span>
        </div>
        <Link
          href={`/services/${service.slug}`}
          className="shrink-0 inline-flex items-center gap-1.5 bg-navy text-white px-3.5 py-2 rounded-lg text-xs font-semibold hover:bg-teal transition-colors whitespace-nowrap"
        >
          View details
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
