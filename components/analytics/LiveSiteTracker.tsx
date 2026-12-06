"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const VID_KEY = "asp_vid_v1";
const SID_KEY = "asp_sid_v1";
const RET_KEY = "asp_returning_v1";
const ATTR_KEY = "asp_first_touch_v1";
const HEARTBEAT_MS = 25_000;

type FirstTouchAttribution = {
  referrer: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string;
  refParam: string;
  bloggerParam: string;
};

function makeId(prefix: string): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 22)}`;
    }
  } catch {}
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function getOrCreateIds(): { visitorId: string; sessionId: string; isReturning: boolean } {
  let visitorId = "";
  let sessionId = "";
  let isReturning = false;

  try {
    const existingVid = window.localStorage.getItem(VID_KEY);
    if (existingVid && existingVid.length >= 8) {
      visitorId = existingVid;
    } else {
      visitorId = makeId("v");
      window.localStorage.setItem(VID_KEY, visitorId);
    }

    const existingSid = window.sessionStorage.getItem(SID_KEY);
    if (existingSid && existingSid.length >= 8) {
      sessionId = existingSid;
      isReturning = window.sessionStorage.getItem(RET_KEY) === "1";
    } else {
      sessionId = makeId("s");
      window.sessionStorage.setItem(SID_KEY, sessionId);
      isReturning = Boolean(existingVid);
      window.sessionStorage.setItem(RET_KEY, isReturning ? "1" : "0");
    }
  } catch {
    visitorId = makeId("v");
    sessionId = makeId("s");
  }

  return { visitorId, sessionId, isReturning };
}

function captureAttribution(search: URLSearchParams): FirstTouchAttribution {
  const incoming: FirstTouchAttribution = {
    referrer: typeof document !== "undefined" ? document.referrer || "" : "",
    utmSource: search.get("utm_source") || "",
    utmMedium: search.get("utm_medium") || "",
    utmCampaign: search.get("utm_campaign") || "",
    utmContent: search.get("utm_content") || "",
    refParam: search.get("ref") || search.get("via") || "",
    bloggerParam: search.get("blogger") || search.get("blog") || search.get("writer") || "",
  };

  const hasExplicitTag = Boolean(
    incoming.utmSource || incoming.utmMedium || incoming.utmCampaign || incoming.refParam || incoming.bloggerParam,
  );

  let isExternalRef = false;
  if (incoming.referrer) {
    try {
      const refHost = new URL(incoming.referrer).hostname.replace(/^www\./, "").toLowerCase();
      const curHost = window.location.hostname.replace(/^www\./, "").toLowerCase();
      isExternalRef = Boolean(refHost && refHost !== curHost);
    } catch {}
  }

  try {
    const storedRaw = window.sessionStorage.getItem(ATTR_KEY);
    const stored: FirstTouchAttribution | null = storedRaw ? JSON.parse(storedRaw) : null;
    if (hasExplicitTag || (isExternalRef && !stored?.referrer && !stored?.utmSource && !stored?.bloggerParam)) {
      const merged: FirstTouchAttribution = {
        referrer: isExternalRef ? incoming.referrer : stored?.referrer || incoming.referrer,
        utmSource: incoming.utmSource || stored?.utmSource || "",
        utmMedium: incoming.utmMedium || stored?.utmMedium || "",
        utmCampaign: incoming.utmCampaign || stored?.utmCampaign || "",
        utmContent: incoming.utmContent || stored?.utmContent || "",
        refParam: incoming.refParam || stored?.refParam || "",
        bloggerParam: incoming.bloggerParam || stored?.bloggerParam || "",
      };
      window.sessionStorage.setItem(ATTR_KEY, JSON.stringify(merged));
      return merged;
    }
    if (stored) return stored;
    window.sessionStorage.setItem(ATTR_KEY, JSON.stringify(incoming));
    return incoming;
  } catch {
    return incoming;
  }
}

function sendTelemetry(payload: Record<string, unknown>, useBeacon = false) {
  const body = JSON.stringify(payload);
  try {
    if (useBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/analytics/collect", blob)) return;
    }
  } catch {}
  try {
    void fetch("/api/analytics/collect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
      credentials: "same-origin",
    });
  } catch {}
}

function currentScrollPct(): number {
  try {
    const doc = document.documentElement;
    const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
    if (maxScroll <= 20) return 100;
    return Math.min(100, Math.max(0, Math.round((window.scrollY / maxScroll) * 100)));
  } catch {
    return 0;
  }
}

function classifyCtaClick(el: HTMLElement): { label: string; target: string } | null {
  const anchor = el.closest("a") as HTMLAnchorElement | null;
  if (anchor) {
    const href = (anchor.getAttribute("href") || "").trim();
    const lower = href.toLowerCase();
    if (lower.startsWith("https://wa.me/") || lower.includes("whatsapp.com")) {
      const text = (anchor.textContent || "").trim().slice(0, 60);
      return { label: text ? `WhatsApp: ${text}` : "WhatsApp Click", target: href.slice(0, 120) };
    }
    if (lower.startsWith("mailto:")) {
      return { label: "Email Founder Click", target: href.slice(0, 120) };
    }
    if (lower.startsWith("tel:")) {
      return { label: "Phone Call Click", target: href.slice(0, 80) };
    }
    if (lower === "/register" || lower.startsWith("/register?")) {
      return { label: "Register CTA", target: "/register" };
    }
    if (lower === "/dashboard/orders/new") {
      return { label: "Start New Order CTA", target: "/dashboard/orders/new" };
    }
    if (lower === "/contact" || lower.startsWith("/contact?")) {
      return { label: "Contact / Request Quote CTA", target: "/contact" };
    }
    if (lower === "/download") {
      return { label: "Download App (PWA) CTA", target: "/download" };
    }
    if (lower === "/ai") {
      return { label: "Open AI Assistant CTA", target: "/ai" };
    }
    if (lower === "/payments" || lower.includes("#payment-methods")) {
      return { label: "Payment Methods CTA", target: "/payments" };
    }
    if (lower.startsWith("/services/")) {
      return { label: `Service Viewed: ${lower.replace("/services/", "")}`, target: lower.slice(0, 140) };
    }
  }
  const btn = el.closest("[data-track-cta]") as HTMLElement | null;
  if (btn) {
    const label = btn.getAttribute("data-track-cta") || "Action";
    return { label: label.slice(0, 100), target: window.location.pathname };
  }
  return null;
}

function TrackerInner() {
  const pathname = usePathname() || "/";
  const searchParams = useSearchParams();
  const idsRef = useRef<{ visitorId: string; sessionId: string; isReturning: boolean } | null>(null);
  const attrRef = useRef<FirstTouchAttribution | null>(null);
  const pathRef = useRef<string>(pathname);
  const visibleSinceRef = useRef<number>(0);
  const totalEngMsRef = useRef<number>(0);
  const maxScrollRef = useRef<number>(0);
  const lastTrackedKeyRef = useRef<string>("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (pathname.startsWith("/api/") || pathname.startsWith("/_next/")) return;

    const ids = idsRef.current || getOrCreateIds();
    idsRef.current = ids;

    const sp = new URLSearchParams(searchParams?.toString() || "");
    const attr = captureAttribution(sp);
    attrRef.current = attr;

    // Flush previous route engagement before resetting
    const flushEngagement = (useBeacon: boolean) => {
      const now = Date.now();
      let ms = totalEngMsRef.current;
      if (document.visibilityState === "visible" && visibleSinceRef.current > 0) {
        ms += Math.max(0, now - visibleSinceRef.current);
      }
      const secs = Math.round(ms / 1000);
      const scroll = Math.max(maxScrollRef.current, currentScrollPct());
      maxScrollRef.current = scroll;
      sendTelemetry(
        {
          eventType: "heartbeat",
          sessionId: ids.sessionId,
          visitorId: ids.visitorId,
          path: pathRef.current,
          pageTitle: document.title || pathRef.current,
          engagementSeconds: secs,
          scrollDepth: scroll,
        },
        useBeacon,
      );
    };

    pathRef.current = pathname;
    totalEngMsRef.current = 0;
    visibleSinceRef.current = document.visibilityState === "visible" ? Date.now() : 0;
    maxScrollRef.current = currentScrollPct();

    const routeKey = `${pathname}|${sp.toString()}`;
    if (lastTrackedKeyRef.current !== routeKey) {
      lastTrackedKeyRef.current = routeKey;
      const tz = (() => {
        try {
          return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
        } catch {
          return "";
        }
      })();

      sendTelemetry({
        eventType: "pageview",
        sessionId: ids.sessionId,
        visitorId: ids.visitorId,
        isReturning: ids.isReturning,
        path: pathname,
        pageTitle: document.title || pathname,
        referrer: attr.referrer,
        utmSource: attr.utmSource,
        utmMedium: attr.utmMedium,
        utmCampaign: attr.utmCampaign,
        utmContent: attr.utmContent,
        refParam: attr.refParam,
        bloggerParam: attr.bloggerParam,
        timezone: tz,
        language: navigator.language || "",
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        engagementSeconds: 0,
        scrollDepth: maxScrollRef.current,
      });
    }

    const onScroll = () => {
      const pct = currentScrollPct();
      if (pct > maxScrollRef.current) maxScrollRef.current = pct;
    };

    const onVisibility = () => {
      const now = Date.now();
      if (document.visibilityState === "hidden") {
        if (visibleSinceRef.current > 0) {
          totalEngMsRef.current += Math.max(0, now - visibleSinceRef.current);
          visibleSinceRef.current = 0;
        }
        flushEngagement(true);
      } else {
        visibleSinceRef.current = now;
      }
    };

    const onPageHide = () => {
      if (visibleSinceRef.current > 0) {
        totalEngMsRef.current += Math.max(0, Date.now() - visibleSinceRef.current);
        visibleSinceRef.current = 0;
      }
      flushEngagement(true);
    };

    const onClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const cta = classifyCtaClick(target);
      if (!cta) return;
      // Only track external/public conversion CTAs to keep conversion metrics crisp
      if (pathRef.current.startsWith("/admin") || pathRef.current.startsWith("/finance")) return;
      sendTelemetry(
        {
          eventType: "conversion",
          sessionId: ids.sessionId,
          visitorId: ids.visitorId,
          isReturning: ids.isReturning,
          path: pathRef.current,
          pageTitle: document.title || pathRef.current,
          referrer: attr.referrer,
          utmSource: attr.utmSource,
          utmMedium: attr.utmMedium,
          utmCampaign: attr.utmCampaign,
          refParam: attr.refParam,
          bloggerParam: attr.bloggerParam,
          actionLabel: cta.label,
          actionTarget: cta.target,
        },
        true,
      );
    };

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        flushEngagement(false);
      }
    }, HEARTBEAT_MS);

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("click", onClick, { passive: true });

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("click", onClick);
      if (visibleSinceRef.current > 0) {
        totalEngMsRef.current += Math.max(0, Date.now() - visibleSinceRef.current);
        visibleSinceRef.current = 0;
      }
      if (totalEngMsRef.current >= 1500) {
        flushEngagement(true);
      }
    };
  }, [pathname, searchParams]);

  return null;
}

export default function LiveSiteTracker() {
  return (
    <Suspense fallback={null}>
      <TrackerInner />
    </Suspense>
  );
}
