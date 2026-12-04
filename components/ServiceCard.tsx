import Link from "next/link";
import type { Service } from "@/lib/types";
import { PLACEHOLDER } from "@/lib/constants";
export default function ServiceCard({ service }: { service: Service }) {
  return (
    <article className="border rounded-xl p-6 hover:shadow-lg transition bg-white">
      <p className="text-xs font-semibold text-teal uppercase tracking-wide">{service.category}</p>
      <h3 className="font-bold text-lg mt-1 text-navy">{service.title}</h3>
      <p className="text-sm text-slate-600 mt-2 line-clamp-3">{service.learning_purpose}</p>
      <div className="flex gap-2 mt-4 text-xs">
        <span className="bg-teal-light text-teal-dark px-2 py-1 rounded-full">{service.format}</span>
        <span className="bg-amber/20 px-2 py-1 rounded-full">Student-authored only</span>
      </div>
      <p className="text-xs text-slate-500 mt-3">Turnaround: {service.turnaround_placeholder && !service.turnaround_placeholder.includes('[PLACEHOLDER') ? service.turnaround_placeholder : 'Agreed after scope review'} • Price: {service.price_placeholder && !service.price_placeholder.includes('[PLACEHOLDER') ? service.price_placeholder : 'Request a quote'}</p>
      <Link href={`/services/${service.slug}`} className="inline-block mt-4 bg-navy text-white px-4 py-2 rounded text-sm font-semibold hover:bg-navy-light">View Details →</Link>
    </article>
  );
}
