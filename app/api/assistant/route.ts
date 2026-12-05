import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicConfig } from "@/lib/management/public-config";
import { publicRates, rateLabel } from "@/lib/management/pricing";
import {
  generateAssistantReply,
  STARTER_SUGGESTIONS,
  type AssistantContext,
} from "@/lib/ai/assistant";

export const dynamic = "force-dynamic";

async function loadPublicAssistantContext(): Promise<AssistantContext> {
  const [cfg, rates, supabase] = await Promise.all([
    publicConfig(),
    publicRates(),
    createClient(),
  ]);

  const [servicesRes, faqsRes, testRes] = await Promise.all([
    supabase
      .from("services")
      .select(
        "id,slug,title,category,description,learning_purpose,inclusions,exclusions,format,turnaround_placeholder,price_placeholder",
      )
      .eq("is_active", true)
      .order("sort_order")
      .limit(50),
    supabase
      .from("faqs")
      .select("question,answer,category")
      .eq("is_active", true)
      .order("sort_order")
      .limit(50),
    supabase
      .from("testimonials")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true)
      .eq("is_placeholder", false),
  ]);

  const services = (servicesRes.data || []).map((s: any) => ({
    ...s,
    price_label: rateLabel(rates, s.id) || null,
  }));

  return {
    business: cfg.business,
    homepage: cfg.homepage,
    service_page: cfg.service_page,
    founders: cfg.founders,
    commercial: cfg.commercial,
    payments: cfg.payments,
    services,
    faqs: (faqsRes.data || []) as any[],
    testimonialCount: testRes.count || 0,
  };
}

export async function GET() {
  try {
    const ctx = await loadPublicAssistantContext();
    return NextResponse.json({
      enabled: true,
      brandName: ctx.business?.name || "ACADEMIC SUPPORT PLATFORM",
      suggestions: STARTER_SUGGESTIONS,
      serviceCount: ctx.services.length,
    });
  } catch {
    return NextResponse.json({
      enabled: true,
      brandName: "ACADEMIC SUPPORT PLATFORM",
      suggestions: STARTER_SUGGESTIONS,
      serviceCount: 0,
    });
  }
}

export async function POST(req: Request) {
  let message = "";
  try {
    const body = await req.json();
    message = typeof body?.message === "string" ? body.message.trim().slice(0, 600) : "";
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  try {
    const ctx = await loadPublicAssistantContext();
    const result = generateAssistantReply(message, ctx);
    return NextResponse.json({
      ...result,
      source: "live-public-config",
      generatedAt: new Date().toISOString(),
    });
  } catch {
    const fallback = generateAssistantReply(message, {
      business: { name: "ACADEMIC SUPPORT PLATFORM" },
      homepage: {},
      service_page: {},
      founders: {},
      commercial: {},
      payments: {},
      services: [],
      faqs: [],
      testimonialCount: 0,
    });
    return NextResponse.json({
      ...fallback,
      source: "fallback-defaults",
      generatedAt: new Date().toISOString(),
    });
  }
}
