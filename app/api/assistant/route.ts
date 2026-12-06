import { NextResponse } from "next/server";
import {
  generateAssistantReply,
  STARTER_SUGGESTIONS,
  summarizePublicKnowledge,
  type AssistantHistoryTurn,
} from "@/lib/ai/assistant";
import { loadPublicAssistantContext } from "@/lib/ai/context";

export const dynamic = "force-dynamic";

function sanitizeHistory(raw: unknown): AssistantHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  const out: AssistantHistoryTurn[] = [];
  for (const item of raw.slice(-8)) {
    if (!item || typeof item !== "object") continue;
    const role = (item as { role?: unknown }).role;
    const text = (item as { text?: unknown }).text;
    if ((role === "user" || role === "assistant") && typeof text === "string") {
      const clean = text.trim().slice(0, 800);
      if (clean) out.push({ role, text: clean });
    }
  }
  return out;
}

export async function GET() {
  try {
    const ctx = await loadPublicAssistantContext();
    const summary = summarizePublicKnowledge(ctx);
    return NextResponse.json({
      enabled: true,
      brandName: ctx.business?.name || "ACADEMIC SUPPORT PLATFORM",
      suggestions: STARTER_SUGGESTIONS,
      serviceCount: summary.services,
      knowledge: summary,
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
  let history: AssistantHistoryTurn[] = [];
  try {
    const body = await req.json();
    message = typeof body?.message === "string" ? body.message.trim().slice(0, 600) : "";
    history = sanitizeHistory(body?.history);
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  try {
    const ctx = await loadPublicAssistantContext();
    const result = generateAssistantReply(message, ctx, history);
    return NextResponse.json({
      ...result,
      source: "live-public-config",
      generatedAt: new Date().toISOString(),
    });
  } catch {
    const fallback = generateAssistantReply(
      message,
      {
        business: { name: "ACADEMIC SUPPORT PLATFORM" },
        homepage: {},
        service_page: {},
        founders: {},
        commercial: {},
        payments: {},
        app_downloads: {},
        social: {},
        services: [],
        faqs: [],
        testimonialCount: 0,
        testimonials: [],
        resources: [],
        policies: [],
      },
      history,
    );
    return NextResponse.json({
      ...fallback,
      source: "fallback-defaults",
      generatedAt: new Date().toISOString(),
    });
  }
}
