import { publicRates, rateLabel } from "@/lib/management/pricing";
import { createClient } from "@/lib/supabase/server";
import ServiceCard from "@/components/ServiceCard";
import { publicConfig } from "@/lib/management/public-config";

export const metadata = { title: "Services" };

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const search = (q || "").trim();
  const [rates, cfg, supabase] = await Promise.all([publicRates(), publicConfig(), createClient()]);
  let query = supabase.from("services").select("*").eq("is_active", true).order("sort_order");
  if (search) query = query.ilike("title", `%${search}%`);
  const { data: services } = await query;
  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">{cfg.service_page.title}</h1>
      <p className="text-slate-600 mt-2 public-copy">{cfg.service_page.description}</p>
      <form className="mt-6 flex max-w-md bg-white border rounded-full p-1.5">
        <input name="q" defaultValue={search} placeholder="Search services..." className="flex-1 px-4 outline-none rounded-full" />
        <button className="bg-teal text-white px-5 py-2 rounded-full font-semibold">Search</button>
      </form>
      <div className="grid md:grid-cols-3 gap-6 mt-8">
        {(services || []).map((s: any) => (
          <ServiceCard key={s.id} service={{ ...s, price_placeholder: rateLabel(rates, s.id) || s.price_placeholder }} />
        ))}
      </div>
      {!services?.length && (
        <p className="text-slate-600 mt-8">
          {search ? `No published services matched "${search}".` : "No published services are currently listed."}
        </p>
      )}
    </div>
  );
}
