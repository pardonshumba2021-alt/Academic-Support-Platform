import "server-only";
import { createClient } from "@/lib/supabase/server";

export type PublicRate = {
  service_id: string;
  currency: string;
  amount: number;
  validity_days: number | null;
};

export async function publicRates(): Promise<PublicRate[]> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("service_pricing_rules")
      .select("service_id,currency,amount,validity_days")
      .eq("is_active", true);
    return (data || []) as PublicRate[];
  } catch {
    return [];
  }
}

export function rateLabel(rates: PublicRate[], serviceId: string) {
  const r = rates.find((x) => x.service_id === serviceId);
  if (!r || r.amount == null) return null;
  return `${r.currency} ${Number(r.amount).toFixed(2)}`;
}
