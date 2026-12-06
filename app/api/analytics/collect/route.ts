import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseJs } from "@supabase/supabase-js";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { classifyTraffic, resolveCountryName } from "@/lib/analytics/blogger-detector";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeDecodeHeader(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return decodeURIComponent(trimmed).slice(0, 100);
  } catch {
    return trimmed.slice(0, 100);
  }
}

function cleanPath(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s.startsWith("/")) return "";
  return s.split("?")[0].split("#")[0].slice(0, 300);
}

export async function POST(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return NextResponse.json({ ok: false, reason: "telemetry_unconfigured" }, { status: 200 });
  }

  let body: Record<string, any> = {};
  try {
    const text = await request.text();
    if (!text || text.length > 16_000) {
      return NextResponse.json({ ok: false, reason: "invalid_size" }, { status: 400 });
    }
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ ok: false, reason: "invalid_json" }, { status: 400 });
    }
    body = parsed;
  } catch {
    return NextResponse.json({ ok: false, reason: "parse_error" }, { status: 400 });
  }

  const sessionId = String(body.sessionId || "").replace(/[^a-zA-Z0-9_\-]/g, "").slice(0, 64);
  const visitorId = String(body.visitorId || sessionId).replace(/[^a-zA-Z0-9_\-]/g, "").slice(0, 64);
  const path = cleanPath(body.path);
  const eventType = ["pageview", "heartbeat", "conversion"].includes(String(body.eventType))
    ? String(body.eventType)
    : "pageview";

  if (sessionId.length < 6 || !path || path.startsWith("/api/") || path.startsWith("/_next/")) {
    return NextResponse.json({ ok: false, reason: "ignored" }, { status: 200 });
  }

  const userAgent = request.headers.get("user-agent") || "";
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const countryCodeRaw = request.headers.get("x-vercel-ip-country") || request.headers.get("cf-ipcountry") || "";
  const countryCode = /^[A-Za-z]{2}$/.test(countryCodeRaw.trim()) ? countryCodeRaw.trim().toUpperCase() : null;
  const countryName = resolveCountryName(countryCode);
  const region = safeDecodeHeader(request.headers.get("x-vercel-ip-country-region"));
  const city = safeDecodeHeader(request.headers.get("x-vercel-ip-city"));
  const headerLang = (request.headers.get("accept-language") || "").split(",")[0]?.trim().slice(0, 24) || null;

  // Prefer explicit first-touch attribution from tracker; fallback to HTTP Referer header
  const referrerCandidate =
    typeof body.referrer === "string" && body.referrer.trim()
      ? body.referrer.trim()
      : request.headers.get("referer") || "";

  const classified = classifyTraffic({
    path,
    host,
    referrer: referrerCandidate,
    utmSource: body.utmSource,
    utmMedium: body.utmMedium,
    utmCampaign: body.utmCampaign,
    refParam: body.refParam,
    bloggerParam: body.bloggerParam,
    userAgent,
  });

  // Optionally detect signed-in role (never fails or blocks anonymous visitors)
  let isAuthenticated = false;
  let userRole: string | null = null;
  try {
    const hasAuthCookie = request.cookies
      .getAll()
      .some((c) => c.name.includes("auth-token") || c.name.startsWith("sb-"));
    if (hasAuthCookie) {
      const serverSb = await createServerSupabase();
      const { data: userData } = await serverSb.auth.getUser();
      if (userData?.user) {
        isAuthenticated = true;
        const { data: prof } = await serverSb
          .from("profiles")
          .select("role")
          .eq("id", userData.user.id)
          .maybeSingle();
        if (prof?.role) userRole = String(prof.role);
      }
    }
  } catch {
    // Ignore cookie lookup errors; record anonymous visit
  }

  const payload = {
    session_id: sessionId,
    visitor_id: visitorId,
    event_type: eventType,
    path,
    page_title: typeof body.pageTitle === "string" ? body.pageTitle.trim().slice(0, 180) : null,
    section_group: classified.sectionGroup,
    referrer_url: classified.referrerUrl,
    referrer_domain: classified.referrerDomain,
    utm_source: typeof body.utmSource === "string" ? body.utmSource.trim().slice(0, 100) : null,
    utm_medium: typeof body.utmMedium === "string" ? body.utmMedium.trim().slice(0, 100) : null,
    utm_campaign: typeof body.utmCampaign === "string" ? body.utmCampaign.trim().slice(0, 120) : null,
    utm_content: typeof body.utmContent === "string" ? body.utmContent.trim().slice(0, 120) : null,
    traffic_channel: classified.trafficChannel,
    is_blogger: classified.isBlogger,
    blogger_platform: classified.bloggerPlatform,
    blogger_signal: classified.bloggerSignal,
    blogger_confidence: classified.bloggerConfidence,
    is_bot: classified.isBot,
    device_type: classified.deviceType,
    browser_family: classified.browserFamily,
    os_family: classified.osFamily,
    country_code: countryCode,
    country_name: countryName,
    region,
    city,
    timezone: typeof body.timezone === "string" ? body.timezone.trim().slice(0, 64) : null,
    language: typeof body.language === "string" ? body.language.trim().slice(0, 24) : headerLang,
    viewport_width: Number.isFinite(Number(body.viewportWidth)) ? Math.round(Number(body.viewportWidth)) : null,
    viewport_height: Number.isFinite(Number(body.viewportHeight)) ? Math.round(Number(body.viewportHeight)) : null,
    engagement_seconds: Number.isFinite(Number(body.engagementSeconds))
      ? Math.max(0, Math.min(86400, Math.round(Number(body.engagementSeconds))))
      : 0,
    scroll_depth: Number.isFinite(Number(body.scrollDepth))
      ? Math.max(0, Math.min(100, Math.round(Number(body.scrollDepth))))
      : 0,
    is_authenticated: isAuthenticated,
    user_role: userRole,
    is_returning: Boolean(body.isReturning),
    action_label: typeof body.actionLabel === "string" ? body.actionLabel.trim().slice(0, 120) : null,
    action_target: typeof body.actionTarget === "string" ? body.actionTarget.trim().slice(0, 240) : null,
    metadata: classified.botName ? { bot_name: classified.botName } : {},
  };

  try {
    const anonClient = createSupabaseJs(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await anonClient.rpc("record_site_visit", { p_payload: payload });
    if (error) {
      return NextResponse.json(
        { ok: false, reason: "rpc_error" },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { ok: true, result: data },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { ok: false, reason: "network_error" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }
}
