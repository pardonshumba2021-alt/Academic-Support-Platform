import "server-only";
import { createClient } from "@/lib/supabase/server";
import { publicConfig } from "@/lib/management/public-config";
import { publicRates, rateLabel } from "@/lib/management/pricing";
import type { AssistantContext } from "@/lib/ai/assistant";

/**
 * Loads ALL live public, RLS-approved platform records published by the Founders.
 * Never reads private tables (`notifications`, `orders`, `invoices`, `enquiries`,
 * `appointments`, `profiles`, `accounting_*`, `employees`, `payroll_*`, etc.)
 * and never exposes draft/placeholder rows.
 */
export async function loadPublicAssistantContext(): Promise<AssistantContext> {
  const [cfg, rates, supabase] = await Promise.all([
    publicConfig(),
    publicRates(),
    createClient(),
  ]);

  const [servicesRes, faqsRes, testimonialsRes, resourcesRes, policiesRes] =
    await Promise.all([
      supabase
        .from("services")
        .select(
          "id,slug,title,category,description,learning_purpose,inclusions,exclusions,format,turnaround_placeholder,price_placeholder",
        )
        .eq("is_active", true)
        .order("sort_order")
        .order("title")
        .limit(100),
      supabase
        .from("faqs")
        .select("question,answer,category")
        .eq("is_active", true)
        .order("sort_order")
        .limit(100),
      supabase
        .from("testimonials")
        .select("name,role,service,quote,rating")
        .eq("is_active", true)
        .eq("is_placeholder", false)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("content_posts")
        .select("slug,title,excerpt,body,published_at")
        .eq("status", "published")
        .order("published_at", { ascending: false })
        .limit(50),
      supabase
        .from("policies")
        .select("type,title,version,content,effective_date")
        .eq("is_active", true)
        .order("effective_date", { ascending: false })
        .limit(15),
    ]);

  const services = (servicesRes.data || []).map((s: any) => ({
    ...s,
    price_label: rateLabel(rates, s.id) || null,
  }));

  const testimonials = (testimonialsRes.data || []) as AssistantContext["testimonials"];

  return {
    business: cfg.business,
    homepage: cfg.homepage,
    service_page: cfg.service_page,
    founders: cfg.founders,
    commercial: cfg.commercial,
    payments: cfg.payments,
    app_downloads: cfg.app_downloads,
    social: cfg.social,
    services,
    faqs: (faqsRes.data || []) as AssistantContext["faqs"],
    testimonialCount: testimonials?.length || 0,
    testimonials: testimonials || [],
    resources: (resourcesRes.data || []) as AssistantContext["resources"],
    policies: (policiesRes.data || []) as AssistantContext["policies"],
  };
}
