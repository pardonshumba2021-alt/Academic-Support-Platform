/**
 * Executive Live Analytics & Decision Intelligence Engine for the Founder Dashboard.
 * Pure, deterministic TypeScript — zero invented trends, zero fabricated benchmarks.
 */

import {
  computeAccountingBooks,
  roundHalfUp,
  type AccountRow,
  type JournalLineRow,
  type JournalRow,
} from "@/lib/accounting/engine";
import { ROLE_CATALOG, ROLE_CATEGORY_LABELS, type RoleCategory } from "@/lib/constants/roles";
import { CHANNEL_META, type TrafficChannel } from "@/lib/analytics/blogger-detector";

export type DateRangeKey = "24h" | "7d" | "30d" | "90d" | "365d" | "all";
export type TrafficScope = "public" | "all";

export type ActiveSessionRow = {
  session_id: string;
  visitor_id: string;
  current_path: string;
  landing_path: string;
  section_group: string;
  page_title: string | null;
  referrer_url: string | null;
  referrer_domain: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  traffic_channel: string;
  is_blogger: boolean;
  blogger_platform: string | null;
  blogger_signal: string | null;
  blogger_confidence: string;
  is_bot: boolean;
  device_type: string;
  browser_family: string | null;
  os_family: string | null;
  country_code: string | null;
  country_name: string | null;
  region: string | null;
  city: string | null;
  timezone: string | null;
  language: string | null;
  pageviews_count: number;
  conversions_count: number;
  engagement_seconds: number;
  max_scroll_depth: number;
  is_authenticated: boolean;
  user_role: string | null;
  is_returning: boolean;
  started_at: string;
  last_seen_at: string;
};

export type VisitEventRow = {
  id: string;
  session_id: string;
  visitor_id: string;
  event_type: "pageview" | "conversion" | string;
  path: string;
  page_title: string | null;
  section_group: string;
  referrer_url: string | null;
  referrer_domain: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  traffic_channel: string;
  is_blogger: boolean;
  blogger_platform: string | null;
  blogger_signal: string | null;
  blogger_confidence: string;
  is_bot: boolean;
  device_type: string;
  browser_family: string | null;
  os_family: string | null;
  country_code: string | null;
  country_name: string | null;
  region: string | null;
  city: string | null;
  engagement_seconds: number;
  scroll_depth: number;
  is_authenticated: boolean;
  user_role: string | null;
  is_returning: boolean;
  action_label: string | null;
  action_target: string | null;
  created_at: string;
  last_seen_at: string;
};

export type TrackedBloggerDomainRow = {
  id: string;
  domain: string;
  blogger_name: string;
  category: string;
  contact_handle: string | null;
  utm_tag: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type FounderRawPayload = {
  founderName: string;
  founderRole: string;
  siteUrl: string;
  generatedAt: string;
  errors: string[];
  providerStatus: {
    inApp: boolean;
    webPush: boolean;
    email: boolean;
    whatsapp: boolean;
    emailProvider: string | null;
    whatsappProvider: string | null;
  };
  activeSessions: ActiveSessionRow[];
  visitEvents: VisitEventRow[];
  trackedBloggers: TrackedBloggerDomainRow[];
  profiles: Record<string, any>[];
  orders: Record<string, any>[];
  enquiries: Record<string, any>[];
  services: Record<string, any>[];
  pricingRules: Record<string, any>[];
  contentPosts: Record<string, any>[];
  faqs: Record<string, any>[];
  testimonials: Record<string, any>[];
  quotes: Record<string, any>[];
  invoices: Record<string, any>[];
  receipts: Record<string, any>[];
  expenses: Record<string, any>[];
  creditNotes: Record<string, any>[];
  refunds: Record<string, any>[];
  paymentSubmissions: Record<string, any>[];
  accountingConfig: Record<string, any> | null;
  accountingAccounts: AccountRow[];
  accountingJournals: JournalRow[];
  accountingLines: JournalLineRow[];
  accountingPeriods: { period_start: string; is_closed: boolean }[];
  accountingReview: Record<string, any> | null;
  accountingReconciliations: Record<string, any>[];
  accountingAuditEvents: Record<string, any>[];
  employees: Record<string, any>[];
  payrollRuns: Record<string, any>[];
  fixedAssets: Record<string, any>[];
  complaints: Record<string, any>[];
  appointments: Record<string, any>[];
  assignments: Record<string, any>[];
  milestones: Record<string, any>[];
  reviews: Record<string, any>[];
  timeLogs: Record<string, any>[];
  orderFiles: Record<string, any>[];
  messages: Record<string, any>[];
  notifications: Record<string, any>[];
  notificationDispatches: Record<string, any>[];
  pushSubscriptionsCount: number;
  workspaceDecisions: Record<string, any>[];
  workspaceRolePermissions: Record<string, any>[];
  policies: Record<string, any>[];
  policyAcknowledgements: Record<string, any>[];
  auditLogs: Record<string, any>[];
  workspaceHistory: Record<string, any>[];
};

export type TimeBucket = {
  key: string;
  label: string;
  shortLabel: string;
  startMs: number;
  endMs: number;
  pageviews: number;
  uniqueVisitors: number;
  bloggerViews: number;
  uniqueBloggers: number;
  conversions: number;
  orders: number;
  enquiries: number;
  signups: number;
  receiptsAmount: number;
  expensesAmount: number;
  movingAvgVisitors: number;
  movingAvgOrders: number;
};

export type ForecastResult = {
  metric: string;
  unit: "count" | "currency";
  ready: boolean;
  reason: string;
  slopePerBucket: number;
  rSquared: number;
  currentAvg: number;
  projectedNext30Days: number;
  direction: "up" | "down" | "flat";
  confidenceLabel: string;
};

export type AnomalyItem = {
  bucketLabel: string;
  metric: string;
  value: number;
  mean: number;
  zScore: number;
  severity: "spike" | "drop";
};

export type PriorityDecision = {
  id: string;
  priority: "critical" | "high" | "medium" | "info";
  domain: string;
  title: string;
  detail: string;
  metricBadge: string;
  href: string;
  ctaLabel: string;
};

export type HealthPillar = {
  key: string;
  label: string;
  score: number;
  max: number;
  status: "strong" | "attention" | "early";
  basis: string;
  href: string;
};

export type AppCornerTile = {
  id: string;
  group: "Public Website" | "Founder & Governance" | "Operations & Academic" | "Finance & Accounting" | "People, HR & Assets" | "Workspaces & Tools";
  title: string;
  href: string;
  description: string;
  primaryMetric: string;
  secondaryMetric: string;
  status: "healthy" | "action" | "setup" | "live";
  roles: string;
};

export type UnifiedEvent = {
  id: string;
  timestamp: string;
  category: "blogger" | "visit" | "conversion" | "order" | "enquiry" | "finance" | "payroll" | "alert" | "audit";
  title: string;
  subtitle: string;
  badge: string;
  href: string;
};

export type DeltaMetric = {
  current: number;
  previous: number;
  pct: number | null;
  label: string;
  trend: "up" | "down" | "flat" | "new";
};

export function computeDelta(current: number, previous: number): DeltaMetric {
  const c = Number.isFinite(current) ? current : 0;
  const p = Number.isFinite(previous) ? previous : 0;
  if (p === 0 && c === 0) return { current: c, previous: p, pct: 0, label: "0%", trend: "flat" };
  if (p === 0 && c > 0) return { current: c, previous: p, pct: null, label: "New", trend: "new" };
  const pct = roundHalfUp(((c - p) / Math.abs(p)) * 100, 1);
  if (pct > 0.4) return { current: c, previous: p, pct, label: `+${pct}%`, trend: "up" };
  if (pct < -0.4) return { current: c, previous: p, pct, label: `${pct}%`, trend: "down" };
  return { current: c, previous: p, pct: 0, label: "0%", trend: "flat" };
}

export function computeHHI(counts: number[]): { hhi: number; level: "diversified" | "moderate" | "concentrated" | "none" } {
  const positive = counts.filter((n) => n > 0);
  const total = positive.reduce((s, n) => s + n, 0);
  if (total <= 0) return { hhi: 0, level: "none" };
  const hhi = Math.round(
    positive.reduce((s, n) => {
      const share = (n / total) * 100;
      return s + share * share;
    }, 0),
  );
  const level = hhi >= 5000 ? "concentrated" : hhi >= 2500 ? "moderate" : "diversified";
  return { hhi, level };
}

export function linearRegressionForecast(
  metric: string,
  unit: "count" | "currency",
  values: number[],
  bucketsPer30Days: number,
): ForecastResult {
  const nonZero = values.filter((v) => v > 0).length;
  const n = values.length;
  const sumY = values.reduce((s, v) => s + v, 0);
  const meanY = n > 0 ? sumY / n : 0;

  if (n < 4 || nonZero < 3) {
    return {
      metric,
      unit,
      ready: false,
      reason: `Need at least 3 active periods (currently ${nonZero}) before statistical projection is meaningful.`,
      slopePerBucket: 0,
      rSquared: 0,
      currentAvg: roundHalfUp(meanY, 2),
      projectedNext30Days: 0,
      direction: "flat",
      confidenceLabel: "Collecting baseline",
    };
  }

  const meanX = (n - 1) / 2;
  let ssXY = 0;
  let ssXX = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    const dy = values[i] - meanY;
    ssXY += dx * dy;
    ssXX += dx * dx;
    ssTot += dy * dy;
  }

  const slope = ssXX > 0 ? ssXY / ssXX : 0;
  const intercept = meanY - slope * meanX;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * i;
    ssRes += (values[i] - pred) ** 2;
  }
  const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, roundHalfUp(1 - ssRes / ssTot, 3))) : 0;

  let projSum = 0;
  const steps = Math.max(1, Math.round(bucketsPer30Days));
  for (let k = 0; k < steps; k++) {
    const yHat = intercept + slope * (n + k);
    projSum += Math.max(0, yHat);
  }
  // If bucketsPer30Days is fractional (e.g., 4.29 weeks), scale smoothly
  const scale = bucketsPer30Days / steps;
  const projectedNext30Days = roundHalfUp(projSum * scale, unit === "currency" ? 2 : 0);

  const relSlope = meanY > 0 ? slope / meanY : 0;
  const direction: "up" | "down" | "flat" = relSlope > 0.03 ? "up" : relSlope < -0.03 ? "down" : "flat";
  const confidenceLabel =
    rSquared >= 0.7 ? `High fit (R² ${rSquared})` : rSquared >= 0.35 ? `Moderate fit (R² ${rSquared})` : `Volatile / low fit (R² ${rSquared})`;

  return {
    metric,
    unit,
    ready: true,
    reason: `OLS regression across ${n} periods (${nonZero} active).`,
    slopePerBucket: roundHalfUp(slope, 2),
    rSquared,
    currentAvg: roundHalfUp(meanY, 2),
    projectedNext30Days,
    direction,
    confidenceLabel,
  };
}

export function detectAnomalies(
  labels: string[],
  metric: string,
  values: number[],
  threshold = 2.0,
): AnomalyItem[] {
  const nonZero = values.filter((v) => v > 0);
  if (values.length < 5 || nonZero.length < 3) return [];
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  const std = Math.sqrt(variance);
  if (std < 0.001) return [];
  const found: AnomalyItem[] = [];
  for (let i = 0; i < values.length; i++) {
    const z = (values[i] - mean) / std;
    if (Math.abs(z) >= threshold) {
      found.push({
        bucketLabel: labels[i],
        metric,
        value: roundHalfUp(values[i], 2),
        mean: roundHalfUp(mean, 2),
        zScore: roundHalfUp(z, 2),
        severity: z > 0 ? "spike" : "drop",
      });
    }
  }
  return found.sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore)).slice(0, 8);
}

function getWindowBounds(range: DateRangeKey, nowMs: number): {
  startMs: number;
  prevStartMs: number;
  prevEndMs: number;
  bucketUnit: "hour" | "day" | "week" | "month";
  bucketCount: number;
  bucketsPer30Days: number;
  label: string;
} {
  const DAY = 86_400_000;
  const HOUR = 3_600_000;
  if (range === "24h") {
    const startMs = nowMs - 24 * HOUR;
    return {
      startMs,
      prevStartMs: startMs - 24 * HOUR,
      prevEndMs: startMs,
      bucketUnit: "hour",
      bucketCount: 24,
      bucketsPer30Days: 24 * 30,
      label: "Last 24 hours",
    };
  }
  if (range === "7d") {
    const startMs = nowMs - 7 * DAY;
    return {
      startMs,
      prevStartMs: startMs - 7 * DAY,
      prevEndMs: startMs,
      bucketUnit: "day",
      bucketCount: 7,
      bucketsPer30Days: 30,
      label: "Last 7 days",
    };
  }
  if (range === "30d") {
    const startMs = nowMs - 30 * DAY;
    return {
      startMs,
      prevStartMs: startMs - 30 * DAY,
      prevEndMs: startMs,
      bucketUnit: "day",
      bucketCount: 30,
      bucketsPer30Days: 30,
      label: "Last 30 days",
    };
  }
  if (range === "90d") {
    const startMs = nowMs - 91 * DAY;
    return {
      startMs,
      prevStartMs: startMs - 91 * DAY,
      prevEndMs: startMs,
      bucketUnit: "week",
      bucketCount: 13,
      bucketsPer30Days: 30 / 7,
      label: "Last 90 days",
    };
  }
  if (range === "365d") {
    const d = new Date(nowMs);
    d.setUTCDate(1);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCMonth(d.getUTCMonth() - 11);
    const startMs = d.getTime();
    return {
      startMs,
      prevStartMs: startMs - 365 * DAY,
      prevEndMs: startMs,
      bucketUnit: "month",
      bucketCount: 12,
      bucketsPer30Days: 1,
      label: "Last 12 months",
    };
  }
  // "all"
  const d = new Date(nowMs);
  d.setUTCDate(1);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCMonth(d.getUTCMonth() - 11);
  return {
    startMs: 0,
    prevStartMs: 0,
    prevEndMs: 0,
    bucketUnit: "month",
    bucketCount: 12,
    bucketsPer30Days: 1,
    label: "All time (12-mo chart)",
  };
}

function buildBuckets(range: DateRangeKey, nowMs: number): TimeBucket[] {
  const w = getWindowBounds(range, nowMs);
  const buckets: TimeBucket[] = [];
  const HOUR = 3_600_000;
  const DAY = 86_400_000;

  if (w.bucketUnit === "hour") {
    const endAnchor = new Date(nowMs);
    endAnchor.setUTCMinutes(0, 0, 0);
    const startAnchor = endAnchor.getTime() - 23 * HOUR;
    for (let i = 0; i < 24; i++) {
      const s = startAnchor + i * HOUR;
      const dt = new Date(s);
      const hh = String(dt.getUTCHours()).padStart(2, "0");
      buckets.push({
        key: dt.toISOString().slice(0, 13),
        label: `${dt.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" })} ${hh}:00 UTC`,
        shortLabel: `${hh}h`,
        startMs: s,
        endMs: s + HOUR,
        pageviews: 0,
        uniqueVisitors: 0,
        bloggerViews: 0,
        uniqueBloggers: 0,
        conversions: 0,
        orders: 0,
        enquiries: 0,
        signups: 0,
        receiptsAmount: 0,
        expensesAmount: 0,
        movingAvgVisitors: 0,
        movingAvgOrders: 0,
      });
    }
    return buckets;
  }

  if (w.bucketUnit === "day") {
    const endAnchor = new Date(nowMs);
    endAnchor.setUTCHours(0, 0, 0, 0);
    const startAnchor = endAnchor.getTime() - (w.bucketCount - 1) * DAY;
    for (let i = 0; i < w.bucketCount; i++) {
      const s = startAnchor + i * DAY;
      const dt = new Date(s);
      buckets.push({
        key: dt.toISOString().slice(0, 10),
        label: dt.toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }),
        shortLabel: dt.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" }),
        startMs: s,
        endMs: s + DAY,
        pageviews: 0,
        uniqueVisitors: 0,
        bloggerViews: 0,
        uniqueBloggers: 0,
        conversions: 0,
        orders: 0,
        enquiries: 0,
        signups: 0,
        receiptsAmount: 0,
        expensesAmount: 0,
        movingAvgVisitors: 0,
        movingAvgOrders: 0,
      });
    }
    return buckets;
  }

  if (w.bucketUnit === "week") {
    const endAnchor = new Date(nowMs);
    endAnchor.setUTCHours(0, 0, 0, 0);
    const startAnchor = endAnchor.getTime() - (w.bucketCount - 1) * 7 * DAY;
    for (let i = 0; i < w.bucketCount; i++) {
      const s = startAnchor + i * 7 * DAY;
      const dt = new Date(s);
      const lbl = dt.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
      buckets.push({
        key: `w-${i}-${dt.toISOString().slice(0, 10)}`,
        label: `Week of ${lbl}`,
        shortLabel: lbl,
        startMs: s,
        endMs: s + 7 * DAY,
        pageviews: 0,
        uniqueVisitors: 0,
        bloggerViews: 0,
        uniqueBloggers: 0,
        conversions: 0,
        orders: 0,
        enquiries: 0,
        signups: 0,
        receiptsAmount: 0,
        expensesAmount: 0,
        movingAvgVisitors: 0,
        movingAvgOrders: 0,
      });
    }
    return buckets;
  }

  // Monthly (12 months)
  const base = new Date(nowMs);
  base.setUTCDate(1);
  base.setUTCHours(0, 0, 0, 0);
  base.setUTCMonth(base.getUTCMonth() - 11);
  for (let i = 0; i < 12; i++) {
    const dt = new Date(base);
    dt.setUTCMonth(base.getUTCMonth() + i);
    const next = new Date(dt);
    next.setUTCMonth(dt.getUTCMonth() + 1);
    buckets.push({
      key: dt.toISOString().slice(0, 7),
      label: dt.toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" }),
      shortLabel: dt.toLocaleDateString("en", { month: "short", timeZone: "UTC" }),
      startMs: dt.getTime(),
      endMs: next.getTime(),
      pageviews: 0,
      uniqueVisitors: 0,
      bloggerViews: 0,
      uniqueBloggers: 0,
      conversions: 0,
      orders: 0,
      enquiries: 0,
      signups: 0,
      receiptsAmount: 0,
      expensesAmount: 0,
      movingAvgVisitors: 0,
      movingAvgOrders: 0,
    });
  }
  return buckets;
}

function parseMs(iso: unknown): number {
  if (!iso) return 0;
  const t = Date.parse(String(iso));
  return Number.isFinite(t) ? t : 0;
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return `${m}m ${String(rem).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function formatBytes(bytes: number): string {
  const b = Math.max(0, bytes || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function computeFounderAnalytics(
  raw: FounderRawPayload,
  options: {
    range: DateRangeKey;
    trafficScope: TrafficScope;
    includeBots?: boolean;
    nowIso?: string;
  },
) {
  const nowMs = parseMs(options.nowIso || raw.generatedAt) || Date.now();
  const win = getWindowBounds(options.range, nowMs);
  const includeBots = Boolean(options.includeBots);
  const liveCutoffMs = nowMs - 5 * 60_000; // 5-minute real-time presence window
  const active15mCutoffMs = nowMs - 15 * 60_000;

  const inCurrent = (ms: number) => (options.range === "all" ? ms > 0 : ms >= win.startMs && ms <= nowMs + 60_000);
  const inPrevious = (ms: number) => options.range !== "all" && ms >= win.prevStartMs && ms < win.prevEndMs;

  const matchesScope = (section: string) =>
    options.trafficScope === "all" ? true : section !== "workspace";

  // ── 1. Live Presence (Active right now, last 5 minutes) ──────────────────────
  const allLive5m = raw.activeSessions.filter((s) => parseMs(s.last_seen_at) >= liveCutoffMs);
  const liveHumans5m = allLive5m.filter((s) => !s.is_bot && matchesScope(s.section_group));
  const liveWorkspaceStaff5m = allLive5m.filter((s) => !s.is_bot && s.section_group === "workspace");
  const liveBloggers5m = allLive5m.filter((s) => s.is_blogger && (!s.is_bot || includeBots) && matchesScope(s.section_group));
  const liveRssReaders5m = allLive5m.filter((s) => s.traffic_channel === "rss_feed_reader");
  const liveBots5m = allLive5m.filter((s) => s.is_bot);
  const liveHumans15m = raw.activeSessions.filter(
    (s) => parseMs(s.last_seen_at) >= active15mCutoffMs && !s.is_bot && matchesScope(s.section_group),
  );
  const liveBloggers15m = liveHumans15m.filter((s) => s.is_blogger);

  // ── 2. Website Visit Events & Blogger Telemetry ──────────────────────────────
  const allScopedEvents = raw.visitEvents.filter((e) => matchesScope(e.section_group));
  const botEventsInWindow = allScopedEvents.filter((e) => e.is_bot && inCurrent(parseMs(e.created_at)));
  const rssReaderEventsInWindow = allScopedEvents.filter(
    (e) => e.traffic_channel === "rss_feed_reader" && inCurrent(parseMs(e.created_at)),
  );

  const curEvents = allScopedEvents.filter(
    (e) => (includeBots ? true : !e.is_bot) && inCurrent(parseMs(e.created_at)),
  );
  const prevEvents = allScopedEvents.filter(
    (e) => (includeBots ? true : !e.is_bot) && inPrevious(parseMs(e.created_at)),
  );

  const curPageviews = curEvents.filter((e) => e.event_type === "pageview");
  const prevPageviews = prevEvents.filter((e) => e.event_type === "pageview");
  const curConversions = curEvents.filter((e) => e.event_type === "conversion");
  const prevConversions = prevEvents.filter((e) => e.event_type === "conversion");

  // Reconstruct session-level attribution in current window (first-touch preserved!)
  type SessionAgg = {
    sessionId: string;
    visitorId: string;
    firstMs: number;
    lastMs: number;
    landingPath: string;
    exitPath: string;
    pageviews: number;
    conversions: number;
    maxEngagement: number;
    maxScroll: number;
    channel: TrafficChannel;
    isBlogger: boolean;
    bloggerPlatform: string | null;
    bloggerSignal: string | null;
    bloggerConfidence: string;
    referrerDomain: string | null;
    referrerUrl: string | null;
    deviceType: string;
    browserFamily: string;
    osFamily: string;
    countryCode: string | null;
    countryName: string | null;
    city: string | null;
    isReturning: boolean;
    isAuthenticated: boolean;
    highIntent: boolean;
    engaged: boolean;
    readResources: boolean;
  };

  const sessionMap = new Map<string, SessionAgg>();
  const sortedCur = [...curEvents].sort((a, b) => parseMs(a.created_at) - parseMs(b.created_at));
  for (const ev of sortedCur) {
    const ms = parseMs(ev.created_at);
    const ch = (ev.traffic_channel in CHANNEL_META ? ev.traffic_channel : "direct") as TrafficChannel;
    const isHighIntentPath =
      ev.section_group === "services" ||
      ev.section_group === "conversion" ||
      ev.section_group === "ai_tools" ||
      ev.path === "/register" ||
      ev.path.startsWith("/dashboard/orders");
    const existing = sessionMap.get(ev.session_id);
    if (!existing) {
      sessionMap.set(ev.session_id, {
        sessionId: ev.session_id,
        visitorId: ev.visitor_id,
        firstMs: ms,
        lastMs: parseMs(ev.last_seen_at) || ms,
        landingPath: ev.path,
        exitPath: ev.path,
        pageviews: ev.event_type === "pageview" ? 1 : 0,
        conversions: ev.event_type === "conversion" ? 1 : 0,
        maxEngagement: num(ev.engagement_seconds),
        maxScroll: num(ev.scroll_depth),
        channel: ch === "internal" ? "direct" : ch,
        isBlogger: Boolean(ev.is_blogger),
        bloggerPlatform: ev.blogger_platform || null,
        bloggerSignal: ev.blogger_signal || null,
        bloggerConfidence: ev.blogger_confidence || "none",
        referrerDomain: ev.referrer_domain || null,
        referrerUrl: ev.referrer_url || null,
        deviceType: ev.device_type || "unknown",
        browserFamily: ev.browser_family || "Unknown",
        osFamily: ev.os_family || "Unknown",
        countryCode: ev.country_code || null,
        countryName: ev.country_name || null,
        city: ev.city || null,
        isReturning: Boolean(ev.is_returning),
        isAuthenticated: Boolean(ev.is_authenticated),
        highIntent: isHighIntentPath,
        engaged: num(ev.engagement_seconds) >= 30 || num(ev.scroll_depth) >= 50,
        readResources: ev.section_group === "resources_blog",
      });
    } else {
      existing.lastMs = Math.max(existing.lastMs, parseMs(ev.last_seen_at) || ms);
      existing.exitPath = ev.path;
      if (ev.event_type === "pageview") existing.pageviews += 1;
      if (ev.event_type === "conversion") existing.conversions += 1;
      existing.maxEngagement = Math.max(existing.maxEngagement, num(ev.engagement_seconds));
      existing.maxScroll = Math.max(existing.maxScroll, num(ev.scroll_depth));
      if (ev.is_blogger && !existing.isBlogger) {
        existing.isBlogger = true;
        existing.channel = ch;
        existing.bloggerPlatform = ev.blogger_platform || existing.bloggerPlatform;
        existing.bloggerSignal = ev.blogger_signal || existing.bloggerSignal;
        existing.bloggerConfidence = ev.blogger_confidence || existing.bloggerConfidence;
      } else if (existing.channel === "direct" && ch !== "direct" && ch !== "internal") {
        existing.channel = ch;
        existing.referrerDomain = ev.referrer_domain || existing.referrerDomain;
        existing.referrerUrl = ev.referrer_url || existing.referrerUrl;
      }
      if (ev.is_authenticated) existing.isAuthenticated = true;
      if (isHighIntentPath) existing.highIntent = true;
      if (existing.pageviews >= 2 || existing.maxEngagement >= 30 || existing.maxScroll >= 50) {
        existing.engaged = true;
      }
      if (ev.section_group === "resources_blog") existing.readResources = true;
    }
  }

  const sessions = Array.from(sessionMap.values());
  const uniqueVisitors = new Set(sessions.map((s) => s.visitorId)).size;
  const prevUniqueVisitors = new Set(prevEvents.map((e) => e.visitor_id)).size;
  const returningVisitors = new Set(sessions.filter((s) => s.isReturning).map((s) => s.visitorId)).size;
  const newVisitors = Math.max(0, uniqueVisitors - returningVisitors);

  const bloggerSessions = sessions.filter((s) => s.isBlogger);
  const uniqueBloggers = new Set(bloggerSessions.map((s) => s.visitorId)).size;
  const prevUniqueBloggers = new Set(prevEvents.filter((e) => e.is_blogger).map((e) => e.visitor_id)).size;
  const bloggerPageviews = curPageviews.filter((e) => e.is_blogger || sessionMap.get(e.session_id)?.isBlogger).length;
  const bloggerConversions = bloggerSessions.filter((s) => s.conversions > 0).length;
  const nonBloggerSessions = sessions.filter((s) => !s.isBlogger);
  const nonBloggerConversions = nonBloggerSessions.filter((s) => s.conversions > 0).length;

  const verifiedBloggerSessions = bloggerSessions.filter((s) => s.bloggerConfidence === "verified").length;
  const likelyBloggerSessions = bloggerSessions.filter((s) => s.bloggerConfidence === "likely").length;
  const readerBotBloggerCount = rssReaderEventsInWindow.length;

  const avgSessionDuration =
    sessions.length > 0
      ? Math.round(sessions.reduce((s, x) => s + x.maxEngagement, 0) / sessions.length)
      : 0;
  const avgScrollDepth =
    sessions.length > 0
      ? Math.round(sessions.reduce((s, x) => s + x.maxScroll, 0) / sessions.length)
      : 0;
  const pagesPerSession =
    sessions.length > 0 ? roundHalfUp(curPageviews.length / sessions.length, 2) : 0;
  const bouncedSessions = sessions.filter(
    (s) => s.pageviews <= 1 && s.maxEngagement < 10 && s.conversions === 0,
  ).length;
  const bounceRate =
    sessions.length > 0 ? roundHalfUp((bouncedSessions / sessions.length) * 100, 1) : 0;

  const avgBloggerDuration =
    bloggerSessions.length > 0
      ? Math.round(bloggerSessions.reduce((s, x) => s + x.maxEngagement, 0) / bloggerSessions.length)
      : 0;
  const avgBloggerScroll =
    bloggerSessions.length > 0
      ? Math.round(bloggerSessions.reduce((s, x) => s + x.maxScroll, 0) / bloggerSessions.length)
      : 0;
  const bloggerConversionRate =
    bloggerSessions.length > 0 ? roundHalfUp((bloggerConversions / bloggerSessions.length) * 100, 1) : 0;
  const generalConversionRate =
    nonBloggerSessions.length > 0 ? roundHalfUp((nonBloggerConversions / nonBloggerSessions.length) * 100, 1) : 0;
  const bloggerSharePct =
    sessions.length > 0 ? roundHalfUp((bloggerSessions.length / sessions.length) * 100, 1) : 0;

  // Breakdown helpers
  const countBy = (items: string[]) => {
    const m = new Map<string, number>();
    for (const k of items) m.set(k, (m.get(k) || 0) + 1);
    return Array.from(m.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
  };

  // Channel mix
  const channelCounts = new Map<TrafficChannel, { sessions: number; pageviews: number; conversions: number }>();
  for (const s of sessions) {
    const cur = channelCounts.get(s.channel) || { sessions: 0, pageviews: 0, conversions: 0 };
    cur.sessions += 1;
    cur.pageviews += s.pageviews;
    cur.conversions += s.conversions;
    channelCounts.set(s.channel, cur);
  }
  const channelBreakdown = (Object.keys(CHANNEL_META) as TrafficChannel[])
    .filter((k) => k !== "internal" && (includeBots || k !== "bot_crawler"))
    .map((key) => {
      const c = channelCounts.get(key) || { sessions: 0, pageviews: 0, conversions: 0 };
      return {
        key,
        ...CHANNEL_META[key],
        sessions: c.sessions,
        pageviews: c.pageviews,
        conversions: c.conversions,
        sharePct: sessions.length > 0 ? roundHalfUp((c.sessions / sessions.length) * 100, 1) : 0,
      };
    })
    .sort((a, b) => b.sessions - a.sessions);

  // Blogger platforms breakdown
  const platformMap = new Map<
    string,
    { platform: string; sessions: number; uniqueVisitors: Set<string>; pageviews: number; conversions: number; totalEng: number; totalScroll: number; confidence: string }
  >();
  for (const s of bloggerSessions) {
    const name = s.bloggerPlatform || s.referrerDomain || "Unclassified Blog";
    const cur = platformMap.get(name) || {
      platform: name,
      sessions: 0,
      uniqueVisitors: new Set<string>(),
      pageviews: 0,
      conversions: 0,
      totalEng: 0,
      totalScroll: 0,
      confidence: s.bloggerConfidence,
    };
    cur.sessions += 1;
    cur.uniqueVisitors.add(s.visitorId);
    cur.pageviews += s.pageviews;
    cur.conversions += s.conversions;
    cur.totalEng += s.maxEngagement;
    cur.totalScroll += s.maxScroll;
    if (s.bloggerConfidence === "verified") cur.confidence = "verified";
    platformMap.set(name, cur);
  }
  const bloggerPlatforms = Array.from(platformMap.values())
    .map((p) => ({
      platform: p.platform,
      sessions: p.sessions,
      uniqueBloggers: p.uniqueVisitors.size,
      pageviews: p.pageviews,
      conversions: p.conversions,
      avgDuration: p.sessions > 0 ? Math.round(p.totalEng / p.sessions) : 0,
      avgScroll: p.sessions > 0 ? Math.round(p.totalScroll / p.sessions) : 0,
      confidence: p.confidence,
      sharePct: bloggerSessions.length > 0 ? roundHalfUp((p.sessions / bloggerSessions.length) * 100, 1) : 0,
    }))
    .sort((a, b) => b.sessions - a.sessions);

  // Blogger landing pages
  const bloggerLandingPages = countBy(bloggerSessions.map((s) => s.landingPath)).slice(0, 10);

  // Top pages table
  const pageMap = new Map<
    string,
    { path: string; title: string; section: string; views: number; visitors: Set<string>; bloggerViews: number; totalEng: number; totalScroll: number; conversions: number }
  >();
  for (const ev of curEvents) {
    const cur = pageMap.get(ev.path) || {
      path: ev.path,
      title: ev.page_title || ev.path,
      section: ev.section_group,
      views: 0,
      visitors: new Set<string>(),
      bloggerViews: 0,
      totalEng: 0,
      totalScroll: 0,
      conversions: 0,
    };
    cur.visitors.add(ev.visitor_id);
    if (ev.event_type === "pageview") {
      cur.views += 1;
      if (ev.is_blogger || sessionMap.get(ev.session_id)?.isBlogger) cur.bloggerViews += 1;
      cur.totalEng += num(ev.engagement_seconds);
      cur.totalScroll += num(ev.scroll_depth);
    } else if (ev.event_type === "conversion") {
      cur.conversions += 1;
    }
    pageMap.set(ev.path, cur);
  }
  const topPages = Array.from(pageMap.values())
    .map((p) => ({
      path: p.path,
      title: p.title,
      section: p.section,
      views: p.views,
      uniqueVisitors: p.visitors.size,
      bloggerViews: p.bloggerViews,
      avgDuration: p.views > 0 ? Math.round(p.totalEng / p.views) : 0,
      avgScroll: p.views > 0 ? Math.round(p.totalScroll / p.views) : 0,
      conversions: p.conversions,
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 20);

  // Top external referrers
  const refMap = new Map<string, { domain: string; sessions: number; isBlogger: boolean; channel: string; conversions: number }>();
  for (const s of sessions) {
    if (!s.referrerDomain || s.channel === "internal") continue;
    const cur = refMap.get(s.referrerDomain) || {
      domain: s.referrerDomain,
      sessions: 0,
      isBlogger: s.isBlogger,
      channel: s.channel,
      conversions: 0,
    };
    cur.sessions += 1;
    cur.conversions += s.conversions;
    if (s.isBlogger) cur.isBlogger = true;
    refMap.set(s.referrerDomain, cur);
  }
  const topReferrers = Array.from(refMap.values()).sort((a, b) => b.sessions - a.sessions).slice(0, 15);

  // Geo breakdown (Countries & Cities)
  const countryMap = new Map<string, { code: string; name: string; sessions: number; bloggers: number }>();
  const cityMap = new Map<string, { city: string; country: string; sessions: number; bloggers: number }>();
  for (const s of sessions) {
    const code = s.countryCode || "UN";
    const name = s.countryName || (code === "UN" ? "Unknown / Local" : code);
    const c = countryMap.get(code) || { code, name, sessions: 0, bloggers: 0 };
    c.sessions += 1;
    if (s.isBlogger) c.bloggers += 1;
    countryMap.set(code, c);
    if (s.city) {
      const ck = `${s.city}|${name}`;
      const ci = cityMap.get(ck) || { city: s.city, country: name, sessions: 0, bloggers: 0 };
      ci.sessions += 1;
      if (s.isBlogger) ci.bloggers += 1;
      cityMap.set(ck, ci);
    }
  }
  const geoCountries = Array.from(countryMap.values()).sort((a, b) => b.sessions - a.sessions).slice(0, 15);
  const geoCities = Array.from(cityMap.values()).sort((a, b) => b.sessions - a.sessions).slice(0, 12);

  // Device, Browser, OS
  const deviceMix = countBy(sessions.map((s) => s.deviceType));
  const browserMix = countBy(sessions.map((s) => s.browserFamily)).slice(0, 8);
  const osMix = countBy(sessions.map((s) => s.osFamily)).slice(0, 8);

  // CTA / Conversion clicks
  const ctaClicks = countBy(curConversions.map((e) => e.action_label || e.action_target || "CTA Click")).slice(0, 12);

  // Bot & AI crawler audit breakdown
  const botBreakdown = countBy(botEventsInWindow.map((e) => e.browser_family || "Unknown Bot")).slice(0, 12);

  // 7x24 Activity Heatmap (UTC day 0=Sun..6=Sat, hour 0..23)
  const heatmap: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
  const bloggerHeatmap: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const ev of curPageviews) {
    const d = new Date(parseMs(ev.created_at));
    if (Number.isNaN(d.getTime())) continue;
    const dow = d.getUTCDay();
    const hr = d.getUTCHours();
    heatmap[dow][hr] += 1;
    if (ev.is_blogger || sessionMap.get(ev.session_id)?.isBlogger) {
      bloggerHeatmap[dow][hr] += 1;
    }
  }
  let heatmapMax = 0;
  let peakSlot = { dow: 0, hour: 0, count: 0 };
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      if (heatmap[d][h] > heatmapMax) {
        heatmapMax = heatmap[d][h];
        peakSlot = { dow: d, hour: h, count: heatmap[d][h] };
      }
    }
  }

  // Recent Blogger Visit Audit Log
  const recentBloggerVisits = [...curPageviews]
    .filter((e) => e.is_blogger)
    .sort((a, b) => parseMs(b.created_at) - parseMs(a.created_at))
    .slice(0, 40);

  // ── 3. Financial & Accounting Books (IFRS / IAS Engine) ──────────────────────
  const fromDateStr =
    options.range === "all"
      ? undefined
      : new Date(win.startMs).toISOString().slice(0, 10);
  const toDateStr = new Date(nowMs).toISOString().slice(0, 10);

  const books = computeAccountingBooks({
    config: raw.accountingConfig,
    accounts: raw.accountingAccounts,
    journals: raw.accountingJournals,
    lines: raw.accountingLines,
    review: raw.accountingReview,
    periods: raw.accountingPeriods,
    invoices: raw.invoices,
    receipts: raw.receipts,
    expenses: raw.expenses,
    fromDate: fromDateStr,
    toDate: toDateStr,
    ownerView: true,
  });

  const repCur = books.reportingCurrency;

  // Commercial subledger metrics
  const curQuotes = raw.quotes.filter((q) => inCurrent(parseMs(q.created_at)));
  const acceptedQuotes = raw.quotes.filter((q) => ["accepted", "approved", "converted"].includes(String(q.status || "").toLowerCase()));
  const totalQuotedValue = roundHalfUp(raw.quotes.reduce((s, q) => s + num(q.amount), 0), 2);
  const quoteAcceptanceRate =
    raw.quotes.length > 0 ? roundHalfUp((acceptedQuotes.length / raw.quotes.length) * 100, 1) : null;
  const avgQuoteValue = raw.quotes.length > 0 ? roundHalfUp(totalQuotedValue / raw.quotes.length, 2) : 0;

  const totalInvoiced = roundHalfUp(raw.invoices.reduce((s, i) => s + num(i.amount), 0), 2);
  const paidInvoices = raw.invoices.filter((i) => String(i.status || "").toLowerCase() === "paid");
  const openInvoices = raw.invoices.filter(
    (i) => !["paid", "cancelled", "void", "voided"].includes(String(i.status || "").toLowerCase()),
  );
  const totalOutstandingAR = roundHalfUp(
    openInvoices.reduce((s, i) => s + (i.balance_amount !== null && i.balance_amount !== undefined ? num(i.balance_amount) : num(i.amount)), 0),
    2,
  );
  const overdueInvoices = openInvoices.filter((i) => i.due_date && parseMs(i.due_date) < nowMs);
  const totalOverdueAR = roundHalfUp(
    overdueInvoices.reduce((s, i) => s + (i.balance_amount !== null && i.balance_amount !== undefined ? num(i.balance_amount) : num(i.amount)), 0),
    2,
  );

  // AR Aging buckets
  const arAging = [
    { label: "Current", count: 0, amount: 0, color: "#8dd5c3" },
    { label: "1–30d", count: 0, amount: 0, color: "#d5bb83" },
    { label: "31–60d", count: 0, amount: 0, color: "#f2b880" },
    { label: "61–90d", count: 0, amount: 0, color: "#f09986" },
    { label: "90+d", count: 0, amount: 0, color: "#f1a6a6" },
  ];
  for (const inv of openInvoices) {
    const bal = inv.balance_amount !== null && inv.balance_amount !== undefined ? num(inv.balance_amount) : num(inv.amount);
    const dueMs = parseMs(inv.due_date);
    const daysLate = dueMs > 0 ? Math.floor((nowMs - dueMs) / 86_400_000) : 0;
    const idx = daysLate <= 0 ? 0 : daysLate <= 30 ? 1 : daysLate <= 60 ? 2 : daysLate <= 90 ? 3 : 4;
    arAging[idx].count += 1;
    arAging[idx].amount = roundHalfUp(arAging[idx].amount + bal, 2);
  }

  const validReceipts = raw.receipts.filter((r) => !["void", "voided", "cancelled", "rejected"].includes(String(r.status || "").toLowerCase()));
  const curReceipts = validReceipts.filter((r) => inCurrent(parseMs(r.payment_date || r.created_at)));
  const prevReceipts = validReceipts.filter((r) => inPrevious(parseMs(r.payment_date || r.created_at)));
  const totalReceiptsAll = roundHalfUp(validReceipts.reduce((s, r) => s + num(r.amount), 0), 2);
  const curReceiptsSum = roundHalfUp(curReceipts.reduce((s, r) => s + num(r.amount), 0), 2);
  const prevReceiptsSum = roundHalfUp(prevReceipts.reduce((s, r) => s + num(r.amount), 0), 2);
  const collectionRate = totalInvoiced > 0 ? roundHalfUp((totalReceiptsAll / totalInvoiced) * 100, 1) : null;

  const receiptMethodMap = new Map<string, { method: string; count: number; amount: number }>();
  for (const r of validReceipts) {
    const m = String(r.method || "Unspecified").trim();
    const cur = receiptMethodMap.get(m) || { method: m, count: 0, amount: 0 };
    cur.count += 1;
    cur.amount = roundHalfUp(cur.amount + num(r.amount), 2);
    receiptMethodMap.set(m, cur);
  }
  const receiptMethods = Array.from(receiptMethodMap.values()).sort((a, b) => b.amount - a.amount);

  const pendingPaymentSubmissions = raw.paymentSubmissions.filter(
    (p) => ["pending", "submitted", "under_review"].includes(String(p.status || "").toLowerCase()),
  );
  const pendingPaymentSum = roundHalfUp(pendingPaymentSubmissions.reduce((s, p) => s + num(p.amount), 0), 2);

  const validExpenses = raw.expenses.filter((e) => !["void", "voided", "cancelled", "rejected"].includes(String(e.status || "").toLowerCase()));
  const curExpenses = validExpenses.filter((e) => inCurrent(parseMs(e.expense_date || e.created_at)));
  const prevExpenses = validExpenses.filter((e) => inPrevious(parseMs(e.expense_date || e.created_at)));
  const totalExpensesAll = roundHalfUp(validExpenses.reduce((s, e) => s + num(e.amount), 0), 2);
  const curExpensesSum = roundHalfUp(curExpenses.reduce((s, e) => s + num(e.amount), 0), 2);
  const prevExpensesSum = roundHalfUp(prevExpenses.reduce((s, e) => s + num(e.amount), 0), 2);

  const expCatMap = new Map<string, { category: string; count: number; amount: number }>();
  for (const e of validExpenses) {
    const cat = String(e.category || "General").trim();
    const cur = expCatMap.get(cat) || { category: cat, count: 0, amount: 0 };
    cur.count += 1;
    cur.amount = roundHalfUp(cur.amount + num(e.amount), 2);
    expCatMap.set(cat, cur);
  }
  const expenseCategories = Array.from(expCatMap.values()).sort((a, b) => b.amount - a.amount);

  const totalRefunds = roundHalfUp(raw.refunds.reduce((s, r) => s + num(r.amount), 0), 2);
  const totalCreditNotes = roundHalfUp(raw.creditNotes.reduce((s, c) => s + num(c.amount), 0), 2);

  // Unit economics & monthly burn / runway
  const avgOrderValue =
    raw.orders.length > 0 && (totalInvoiced > 0 || totalQuotedValue > 0)
      ? roundHalfUp((totalInvoiced > 0 ? totalInvoiced : totalQuotedValue) / raw.orders.length, 2)
      : 0;
  const last30Expenses = validExpenses
    .filter((e) => parseMs(e.expense_date || e.created_at) >= nowMs - 30 * 86_400_000)
    .reduce((s, e) => s + num(e.amount), 0);
  const latestActivePayroll = raw.payrollRuns
    .filter((r) => String(r.status || "") !== "voided")
    .sort((a, b) => String(b.period_month || "").localeCompare(String(a.period_month || "")))[0];
  const latestPayrollCtc = latestActivePayroll ? num(latestActivePayroll.reporting_total_ctc ?? latestActivePayroll.total_cost_to_company) : 0;
  const monthlyBurnRate = roundHalfUp(last30Expenses + latestPayrollCtc, 2);
  const cashBase = books.totalCashBalance > 0 ? books.totalCashBalance : Math.max(0, totalReceiptsAll - totalExpensesAll);
  const cashRunwayMonths = monthlyBurnRate > 0 ? roundHalfUp(cashBase / monthlyBurnRate, 1) : null;
  const netMarginPct =
    books.totalRevenue > 0 ? roundHalfUp((books.netProfitPeriod / books.totalRevenue) * 100, 1) : null;
  const payrollToRevenuePct =
    books.totalRevenue > 0 && latestPayrollCtc > 0
      ? roundHalfUp((latestPayrollCtc / books.totalRevenue) * 100, 1)
      : null;

  // Fixed Assets summary
  const activeAssets = raw.fixedAssets.filter((a) => !["disposed", "written_off"].includes(String(a.status || "").toLowerCase()));
  const assetTotalCost = roundHalfUp(activeAssets.reduce((s, a) => s + num(a.reporting_cost ?? a.purchase_cost), 0), 2);
  const assetTotalAccDepr = roundHalfUp(activeAssets.reduce((s, a) => s + num(a.accumulated_depreciation), 0), 2);
  const assetTotalNbv = roundHalfUp(Math.max(0, assetTotalCost - assetTotalAccDepr), 2);
  const assetCurrentCount = activeAssets.filter((a) => a.balance_class === "current").length;
  const assetNonCurrentCount = activeAssets.filter((a) => a.balance_class !== "current").length;
  const assetMonthlyDepr = roundHalfUp(
    activeAssets.reduce((s, a) => {
      if (a.balance_class === "current" || a.depreciation_method === "none" || a.status !== "active") return s;
      const cost = num(a.reporting_cost ?? a.purchase_cost);
      const acc = num(a.accumulated_depreciation);
      const res = num(a.residual_value);
      const nbv = Math.max(0, cost - acc);
      const deprRem = Math.max(0, nbv - res);
      if (deprRem <= 0) return s;
      if (a.depreciation_method === "reducing_balance") {
        const rate = num(a.annual_depr_rate);
        return s + (rate > 0 ? Math.min(deprRem, (nbv * (rate / 100)) / 12) : 0);
      }
      const life = num(a.useful_life_months);
      return s + (life > 0 ? Math.min(deprRem, Math.max(0, cost - res) / life) : 0);
    }, 0),
    2,
  );
  const assetConditionMix = countBy(activeAssets.map((a) => String(a.condition || "good")));
  const assetUnlinkedGl = activeAssets.filter((a) => !a.acquisition_journal_id && num(a.purchase_cost) > 0).length;

  // ── 4. Operations, Academic Delivery & SLA Intelligence ──────────────────────
  const curOrders = raw.orders.filter((o) => inCurrent(parseMs(o.created_at)));
  const prevOrders = raw.orders.filter((o) => inPrevious(parseMs(o.created_at)));
  const orderStatusMix = countBy(raw.orders.map((o) => String(o.status || "submitted")));
  const ordersNeedingReview = raw.orders.filter(
    (o) => ["submitted", "under_review", "awaiting_review", "paused_integrity"].includes(String(o.status || "")) || Boolean(o.integrity_flag),
  );
  const activeOrders = raw.orders.filter(
    (o) => !["completed", "delivered", "cancelled", "closed"].includes(String(o.status || "")),
  );
  const completedOrders = raw.orders.filter((o) => ["completed", "delivered", "closed"].includes(String(o.status || "")));
  const unassignedOrders = activeOrders.filter((o) => !o.assigned_to);
  const flaggedOrders = raw.orders.filter((o) => Boolean(o.integrity_flag));

  const sla = { overdue: 0, due48h: 0, due7d: 0, onTrack: 0, noDeadline: 0 };
  for (const o of activeOrders) {
    const dl = parseMs(o.deadline);
    if (!dl) {
      sla.noDeadline += 1;
    } else if (dl < nowMs) {
      sla.overdue += 1;
    } else if (dl <= nowMs + 48 * 3_600_000) {
      sla.due48h += 1;
    } else if (dl <= nowMs + 7 * 86_400_000) {
      sla.due7d += 1;
    } else {
      sla.onTrack += 1;
    }
  }

  const serviceNameMap = new Map<string, string>(raw.services.map((s) => [String(s.id), String(s.title || s.slug || "Service")]));
  const serviceDemandMap = new Map<string, { service: string; orders: number }>();
  for (const o of raw.orders) {
    const key = o.service_id ? serviceNameMap.get(String(o.service_id)) || "Other Service" : String(o.subject || "General Support");
    const cur = serviceDemandMap.get(key) || { service: key, orders: 0 };
    cur.orders += 1;
    serviceDemandMap.set(key, cur);
  }
  const serviceDemand = Array.from(serviceDemandMap.values()).sort((a, b) => b.orders - a.orders).slice(0, 10);
  const academicLevelMix = countBy(raw.orders.map((o) => String(o.academic_level || "Not specified")));

  // Tutors & Time logs
  const profileNameMap = new Map<string, string>(raw.profiles.map((p) => [String(p.id), String(p.full_name || p.email || "User")]));
  const totalLoggedMinutes = raw.timeLogs.reduce((s, t) => s + num(t.duration_minutes), 0);
  const tutorWorkloadMap = new Map<string, { name: string; activeOrders: number; loggedHours: number }>();
  for (const o of activeOrders) {
    if (!o.assigned_to) continue;
    const id = String(o.assigned_to);
    const cur = tutorWorkloadMap.get(id) || { name: profileNameMap.get(id) || "Assigned Staff", activeOrders: 0, loggedHours: 0 };
    cur.activeOrders += 1;
    tutorWorkloadMap.set(id, cur);
  }
  for (const t of raw.timeLogs) {
    if (!t.tutor_id) continue;
    const id = String(t.tutor_id);
    const cur = tutorWorkloadMap.get(id) || { name: profileNameMap.get(id) || "Staff", activeOrders: 0, loggedHours: 0 };
    cur.loggedHours = roundHalfUp(cur.loggedHours + num(t.duration_minutes) / 60, 1);
    tutorWorkloadMap.set(id, cur);
  }
  const tutorWorkload = Array.from(tutorWorkloadMap.values()).sort((a, b) => b.activeOrders - a.activeOrders || b.loggedHours - a.loggedHours);

  // Enquiries, Complaints, Appointments, Milestones, Vault, Messages, Reviews
  const curEnquiries = raw.enquiries.filter((e) => inCurrent(parseMs(e.created_at)));
  const prevEnquiries = raw.enquiries.filter((e) => inPrevious(parseMs(e.created_at)));
  const openEnquiries = raw.enquiries.filter((e) => !["resolved", "closed", "converted", "archived", "spam"].includes(String(e.status || "").toLowerCase()));
  const openComplaints = raw.complaints.filter((c) => !["resolved", "closed"].includes(String(c.status || "").toLowerCase()));
  const upcomingAppointments = raw.appointments.filter((a) => parseMs(a.scheduled_at) >= nowMs && !["cancelled", "declined", "no_show", "completed"].includes(String(a.status || "").toLowerCase()));
  const pendingAppointments = raw.appointments.filter((a) => ["requested", "proposed", "reschedule_requested"].includes(String(a.status || "").toLowerCase()));
  const completedMilestones = raw.milestones.filter((m) => String(m.status || "").toLowerCase() === "completed").length;
  const milestoneRate = raw.milestones.length > 0 ? roundHalfUp((completedMilestones / raw.milestones.length) * 100, 1) : null;
  const vaultBytes = raw.orderFiles.reduce((s, f) => s + num(f.file_size), 0);
  const vaultDeliverables = raw.orderFiles.filter((f) => Boolean(f.is_deliverable)).length;
  const unreadMessages = raw.messages.filter((m) => !m.is_read).length;
  const approvedReviews = raw.reviews.filter((r) => String(r.decision || "").toLowerCase() === "approved").length;

  // ── 5. People, 20-Role RBAC & HR / Payroll Intelligence ──────────────────────
  const curSignups = raw.profiles.filter((p) => inCurrent(parseMs(p.created_at)));
  const prevSignups = raw.profiles.filter((p) => inPrevious(parseMs(p.created_at)));
  const activeProfiles = raw.profiles.filter((p) => !p.is_suspended);
  const suspendedProfiles = raw.profiles.filter((p) => Boolean(p.is_suspended));

  const roleCountMap = new Map<string, number>();
  for (const p of raw.profiles) {
    const r = String(p.role || "student");
    roleCountMap.set(r, (roleCountMap.get(r) || 0) + 1);
  }
  const roleDistribution = ROLE_CATALOG.map((meta) => ({
    key: meta.key,
    label: meta.label,
    category: meta.category,
    count: roleCountMap.get(meta.key) || 0,
  })).filter((r) => r.count > 0);

  const roleCategoryCounts = (Object.keys(ROLE_CATEGORY_LABELS) as RoleCategory[]).map((cat) => ({
    category: cat,
    label: ROLE_CATEGORY_LABELS[cat],
    count: ROLE_CATALOG.filter((m) => m.category === cat).reduce((s, m) => s + (roleCountMap.get(m.key) || 0), 0),
  }));

  const profileCountries = countBy(raw.profiles.map((p) => String(p.country || "Not set"))).slice(0, 10);
  const profileInstitutions = countBy(
    raw.profiles.filter((p) => p.institution_name).map((p) => String(p.institution_name)),
  ).slice(0, 10);

  const activeEmployees = raw.employees.filter((e) => ["active", "probation"].includes(String(e.status || "active")));
  const linkedEmployees = raw.employees.filter((e) => Boolean(e.profile_id));
  const employeeDepartments = countBy(raw.employees.map((e) => String(e.department || "Unassigned")));
  const totalBasePayrollMonthly = roundHalfUp(
    activeEmployees.reduce(
      (s, e) => s + num(e.base_salary) + num(e.housing_allowance) + num(e.transport_allowance) + num(e.other_allowance),
      0,
    ),
    2,
  );

  const nonVoidPayrollRuns = raw.payrollRuns.filter((r) => String(r.status || "") !== "voided");
  const pendingPayrollRuns = nonVoidPayrollRuns.filter((r) => ["draft", "reviewed", "approved"].includes(String(r.status || "")));
  const totalPayrollGross = roundHalfUp(nonVoidPayrollRuns.reduce((s, r) => s + num(r.reporting_total_gross ?? r.total_gross), 0), 2);
  const totalPayrollNet = roundHalfUp(nonVoidPayrollRuns.reduce((s, r) => s + num(r.reporting_total_net ?? r.total_net), 0), 2);
  const totalPayrollCtc = roundHalfUp(nonVoidPayrollRuns.reduce((s, r) => s + num(r.reporting_total_ctc ?? r.total_cost_to_company), 0), 2);
  const totalPayrollStatutory = roundHalfUp(
    nonVoidPayrollRuns.reduce(
      (s, r) =>
        s +
        num(r.total_paye) +
        num(r.total_aids_levy) +
        num(r.total_nssa_employee) +
        num(r.total_nssa_employer),
      0,
    ),
    2,
  );

  const enabledPermissions = raw.workspaceRolePermissions.filter((p) => Boolean(p.enabled)).length;
  const totalPermissions = raw.workspaceRolePermissions.length;

  // ── 6. Content, Services, Notifications & Governance ─────────────────────────
  const activeServices = raw.services.filter((s) => Boolean(s.is_active));
  const publishedPosts = raw.contentPosts.filter((p) => String(p.status || "") === "published");
  const draftPosts = raw.contentPosts.filter((p) => String(p.status || "") !== "published");
  const activeFaqs = raw.faqs.filter((f) => Boolean(f.is_active));
  const verifiedTestimonials = raw.testimonials.filter((t) => Boolean(t.is_active) && !t.is_placeholder);
  const placeholderTestimonials = raw.testimonials.filter((t) => Boolean(t.is_placeholder));
  const avgTestimonialRating =
    raw.testimonials.length > 0
      ? roundHalfUp(raw.testimonials.reduce((s, t) => s + num(t.rating || 0), 0) / raw.testimonials.length, 2)
      : null;

  const unreadNotifications = raw.notifications.filter((n) => !n.is_read).length;
  const dispatchChannelMap = new Map<string, { channel: string; total: number; sent: number; fallback: number; failed: number }>();
  for (const d of raw.notificationDispatches) {
    const ch = String(d.channel || "in_app");
    const cur = dispatchChannelMap.get(ch) || { channel: ch, total: 0, sent: 0, fallback: 0, failed: 0 };
    cur.total += 1;
    const st = String(d.status || "").toLowerCase();
    if (["sent", "delivered", "ok"].includes(st)) cur.sent += 1;
    else if (["fallback", "queued", "manual", "pending", "skipped", "unconfigured"].includes(st)) cur.fallback += 1;
    else cur.failed += 1;
    dispatchChannelMap.set(ch, cur);
  }
  const dispatchByChannel = Array.from(dispatchChannelMap.values()).sort((a, b) => b.total - a.total);

  const activePolicies = raw.policies.filter((p) => Boolean(p.is_active));
  const approvedDecisions = raw.workspaceDecisions.filter((d) => ["approved", "enacted", "completed"].includes(String(d.workflow_state || "").toLowerCase()));
  const pendingDecisions = raw.workspaceDecisions.filter((d) => !["approved", "enacted", "completed", "archived"].includes(String(d.workflow_state || "").toLowerCase()));

  // ── 7. Time-Series Buckets + Moving Averages ─────────────────────────────────
  const buckets = buildBuckets(options.range, nowMs);
  const bucketVisitors = buckets.map(() => new Set<string>());
  const bucketBloggers = buckets.map(() => new Set<string>());

  const placeInBucket = (ms: number): number => {
    if (!buckets.length || ms < buckets[0].startMs) return -1;
    for (let i = buckets.length - 1; i >= 0; i--) {
      if (ms >= buckets[i].startMs && ms < buckets[i].endMs) return i;
    }
    if (ms >= buckets[buckets.length - 1].startMs && ms <= buckets[buckets.length - 1].endMs + 60_000) {
      return buckets.length - 1;
    }
    return -1;
  };

  for (const ev of allScopedEvents) {
    if (!includeBots && ev.is_bot) continue;
    const idx = placeInBucket(parseMs(ev.created_at));
    if (idx < 0) continue;
    if (ev.event_type === "pageview") {
      buckets[idx].pageviews += 1;
      bucketVisitors[idx].add(ev.visitor_id);
      if (ev.is_blogger || sessionMap.get(ev.session_id)?.isBlogger) {
        buckets[idx].bloggerViews += 1;
        bucketBloggers[idx].add(ev.visitor_id);
      }
    } else if (ev.event_type === "conversion") {
      buckets[idx].conversions += 1;
    }
  }
  for (let i = 0; i < buckets.length; i++) {
    buckets[i].uniqueVisitors = bucketVisitors[i].size;
    buckets[i].uniqueBloggers = bucketBloggers[i].size;
  }
  for (const o of raw.orders) {
    const idx = placeInBucket(parseMs(o.created_at));
    if (idx >= 0) buckets[idx].orders += 1;
  }
  for (const e of raw.enquiries) {
    const idx = placeInBucket(parseMs(e.created_at));
    if (idx >= 0) buckets[idx].enquiries += 1;
  }
  for (const p of raw.profiles) {
    const idx = placeInBucket(parseMs(p.created_at));
    if (idx >= 0) buckets[idx].signups += 1;
  }
  for (const r of validReceipts) {
    const idx = placeInBucket(parseMs(r.payment_date || r.created_at));
    if (idx >= 0) buckets[idx].receiptsAmount = roundHalfUp(buckets[idx].receiptsAmount + num(r.amount), 2);
  }
  for (const ex of validExpenses) {
    const idx = placeInBucket(parseMs(ex.expense_date || ex.created_at));
    if (idx >= 0) buckets[idx].expensesAmount = roundHalfUp(buckets[idx].expensesAmount + num(ex.amount), 2);
  }

  const maWin = buckets.length >= 14 ? 7 : 3;
  for (let i = 0; i < buckets.length; i++) {
    const from = Math.max(0, i - maWin + 1);
    const slice = buckets.slice(from, i + 1);
    buckets[i].movingAvgVisitors = roundHalfUp(
      slice.reduce((s, b) => s + b.uniqueVisitors, 0) / slice.length,
      1,
    );
    buckets[i].movingAvgOrders = roundHalfUp(
      slice.reduce((s, b) => s + b.orders, 0) / slice.length,
      2,
    );
  }

  // ── 8. Statistical Forecasts, Concentration (HHI) & Anomaly Detection ───────
  const forecasts: ForecastResult[] = [
    linearRegressionForecast("Unique Website Visitors", "count", buckets.map((b) => b.uniqueVisitors), win.bucketsPer30Days),
    linearRegressionForecast("Unique Bloggers & Editorial", "count", buckets.map((b) => b.uniqueBloggers), win.bucketsPer30Days),
    linearRegressionForecast("Learning Requests (Orders)", "count", buckets.map((b) => b.orders), win.bucketsPer30Days),
    linearRegressionForecast(`Cash Receipts (${repCur})`, "currency", buckets.map((b) => b.receiptsAmount), win.bucketsPer30Days),
  ];

  const bucketLabels = buckets.map((b) => b.shortLabel);
  const anomalies: AnomalyItem[] = [
    ...detectAnomalies(bucketLabels, "Pageviews", buckets.map((b) => b.pageviews)),
    ...detectAnomalies(bucketLabels, "Blogger Views", buckets.map((b) => b.bloggerViews)),
    ...detectAnomalies(bucketLabels, "Orders", buckets.map((b) => b.orders)),
    ...detectAnomalies(bucketLabels, `Receipts (${repCur})`, buckets.map((b) => b.receiptsAmount)),
  ]
    .sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore))
    .slice(0, 8);

  const trafficConcentration = computeHHI(channelBreakdown.map((c) => c.sessions));
  const bloggerConcentration = computeHHI(bloggerPlatforms.map((p) => p.sessions));
  const serviceConcentration = computeHHI(serviceDemand.map((s) => s.orders));

  // ── 9. Conversion Funnel ─────────────────────────────────────────────────────
  const engagedSessions = sessions.filter((s) => s.engaged).length;
  const highIntentSessions = sessions.filter((s) => s.highIntent).length;
  const funnelSteps = [
    { label: "Total Sessions", value: sessions.length, href: "/admin/analytics", color: "#8dd5c3" },
    { label: "Engaged (≥30s / ≥50% scroll)", value: engagedSessions, href: "/admin/analytics", color: "#7ea8f8" },
    { label: "High-Intent Pages", value: highIntentSessions, href: "/admin/services", color: "#c09cf5" },
    { label: "CTA / Conversion Clicks", value: curConversions.length, href: "/admin/analytics", color: "#57d1e8" },
    { label: "Enquiries & Signups", value: curEnquiries.length + curSignups.length, href: "/admin/enquiries", color: "#d5bb83" },
    { label: "Orders Created", value: curOrders.length, href: "/admin/orders", color: "#f2b880" },
    { label: "Quoted", value: curQuotes.length, href: "/finance/quotes", color: "#99c4a1" },
    { label: "Paid Receipts", value: curReceipts.length, href: "/finance/receipts", color: "#8dd5c3" },
  ];

  // ── 10. Transparent 6-Pillar Executive Health Score (0–100) ─────────────────
  const passedConcepts = books.concepts.filter((c) => c.status === "verified").length;
  const totalConcepts = books.concepts.length || 11;
  const finScore = Math.round((passedConcepts / totalConcepts) * 16 + (books.booksInAgreement ? 4 : 0)); // /20

  const commScore = Math.min(
    18,
    (activeServices.length > 0 ? 5 : 0) +
      (raw.pricingRules.length > 0 ? 3 : 0) +
      (raw.orders.length > 0 ? 4 : 0) +
      (totalReceiptsAll > 0 ? 3 : 0) +
      (pendingPaymentSubmissions.length === 0 && overdueInvoices.length === 0 ? 3 : overdueInvoices.length === 0 ? 2 : 0),
  ); // /18

  const opsScore = Math.min(
    18,
    (sla.overdue === 0 ? 6 : Math.max(0, 6 - sla.overdue * 2)) +
      (openComplaints.length === 0 ? 4 : Math.max(0, 4 - openComplaints.length * 2)) +
      (flaggedOrders.length === 0 ? 4 : 2) +
      (unassignedOrders.length === 0 ? 4 : Math.max(1, 4 - unassignedOrders.length)),
  ); // /18

  const audienceScore = Math.min(
    16,
    (publishedPosts.length > 0 ? 4 : 0) +
      (activeFaqs.length >= 3 ? 3 : activeFaqs.length) +
      (sessions.length > 0 ? 5 : 0) +
      (bloggerSessions.length > 0 || raw.trackedBloggers.length > 0 ? 4 : 0),
  ); // /16

  const peopleScore = Math.min(
    14,
    (activeProfiles.length >= 2 ? 4 : 2) +
      (enabledPermissions > 0 ? 4 : 0) +
      (raw.employees.length > 0 ? 3 : 0) +
      (nonVoidPayrollRuns.length > 0 || raw.fixedAssets.length > 0 ? 3 : 0),
  ); // /14

  const govScore = Math.min(
    14,
    (activePolicies.length >= 3 ? 4 : activePolicies.length) +
      (raw.providerStatus.inApp && raw.providerStatus.webPush ? 4 : 2) +
      (raw.providerStatus.email || raw.providerStatus.whatsapp ? 3 : 0) +
      (approvedDecisions.length > 0 ? 3 : raw.workspaceDecisions.length > 0 ? 1 : 0),
  ); // /14

  const healthPillars: HealthPillar[] = [
    {
      key: "finance",
      label: "Financial Controls",
      score: finScore,
      max: 20,
      status: finScore >= 16 ? "strong" : finScore >= 10 ? "attention" : "early",
      basis: `${passedConcepts}/${totalConcepts} accounting checks · ${books.booksInAgreement ? "Books balanced" : "Variance detected"}`,
      href: "/finance/ledger",
    },
    {
      key: "commercial",
      label: "Commercial Flow",
      score: commScore,
      max: 18,
      status: commScore >= 14 ? "strong" : commScore >= 9 ? "attention" : "early",
      basis: `${activeServices.length} live services · ${raw.orders.length} orders · ${overdueInvoices.length} overdue`,
      href: "/finance",
    },
    {
      key: "operations",
      label: "Delivery & SLA",
      score: opsScore,
      max: 18,
      status: opsScore >= 14 ? "strong" : opsScore >= 10 ? "attention" : "early",
      basis: `${sla.overdue} overdue · ${unassignedOrders.length} unassigned · ${openComplaints.length} open complaints`,
      href: "/admin/orders",
    },
    {
      key: "audience",
      label: "Audience & Bloggers",
      score: audienceScore,
      max: 16,
      status: audienceScore >= 12 ? "strong" : audienceScore >= 7 ? "attention" : "early",
      basis: `${uniqueVisitors} visitors · ${uniqueBloggers} bloggers · ${publishedPosts.length} published guides`,
      href: "/admin/analytics",
    },
    {
      key: "people",
      label: "People & Payroll",
      score: peopleScore,
      max: 14,
      status: peopleScore >= 11 ? "strong" : peopleScore >= 7 ? "attention" : "early",
      basis: `${activeProfiles.length} active profiles · ${raw.employees.length} employees · ${enabledPermissions} perms`,
      href: "/finance/payroll",
    },
    {
      key: "governance",
      label: "Governance & Comms",
      score: govScore,
      max: 14,
      status: govScore >= 11 ? "strong" : govScore >= 6 ? "attention" : "early",
      basis: `${activePolicies.length} policies · Web Push ${raw.providerStatus.webPush ? "ON" : "OFF"} · Email/WA ${raw.providerStatus.email || raw.providerStatus.whatsapp ? "ON" : "Pending keys"}`,
      href: "/admin/governance",
    },
  ];

  const overallHealthScore = healthPillars.reduce((s, p) => s + p.score, 0);

  // ── 11. Actionable Priority Decision Queue ──────────────────────────────────
  const decisions: PriorityDecision[] = [];

  if (!books.booksInAgreement) {
    decisions.push({
      id: "books-variance",
      priority: "critical",
      domain: "Accounting",
      title: "General Ledger agreement check requires review",
      detail: `Trial balance variance ${books.tbVariance} · Balance sheet equation variance ${books.equationVariance}. Inspect posted journals before reporting.`,
      metricBadge: "Action required",
      href: "/finance/ledger",
      ctaLabel: "Inspect ledger",
    });
  }
  if (sla.overdue > 0) {
    decisions.push({
      id: "sla-overdue",
      priority: "critical",
      domain: "Operations",
      title: `${sla.overdue} active order${sla.overdue === 1 ? "" : "s"} past deadline`,
      detail: "Reassign capacity or update the learner immediately to protect delivery SLA and trust.",
      metricBadge: `${sla.overdue} overdue`,
      href: "/admin/orders",
      ctaLabel: "Open orders",
    });
  }
  if (pendingPaymentSubmissions.length > 0) {
    decisions.push({
      id: "pending-payments",
      priority: "high",
      domain: "Finance",
      title: `${pendingPaymentSubmissions.length} student payment proof${pendingPaymentSubmissions.length === 1 ? "" : "s"} awaiting verification`,
      detail: `Submitted total: ${repCur} ${pendingPaymentSum.toLocaleString("en-US", { minimumFractionDigits: 2 })}. Verify reference and issue official receipt.`,
      metricBadge: `${pendingPaymentSubmissions.length} pending`,
      href: "/finance/receipts",
      ctaLabel: "Verify receipts",
    });
  }
  if (overdueInvoices.length > 0) {
    decisions.push({
      id: "overdue-ar",
      priority: "high",
      domain: "Receivables",
      title: `${overdueInvoices.length} overdue invoice${overdueInvoices.length === 1 ? "" : "s"} (${repCur} ${totalOverdueAR.toLocaleString("en-US", { minimumFractionDigits: 2 })})`,
      detail: "Follow up on past-due balances to strengthen working capital and cash flow.",
      metricBadge: `${repCur} ${totalOverdueAR.toFixed(0)}`,
      href: "/finance/invoices",
      ctaLabel: "Chase invoices",
    });
  }
  if (ordersNeedingReview.length > 0) {
    decisions.push({
      id: "orders-review",
      priority: "high",
      domain: "Academic Delivery",
      title: `${ordersNeedingReview.length} learning request${ordersNeedingReview.length === 1 ? "" : "s"} awaiting scope / review`,
      detail: `${unassignedOrders.length} active order${unassignedOrders.length === 1 ? "" : "s"} currently unassigned. Scope quickly to accelerate quote conversion.`,
      metricBadge: `${ordersNeedingReview.length} in queue`,
      href: "/admin/orders",
      ctaLabel: "Review requests",
    });
  }
  if (books.draftJournalsCount > 0 || books.approvedJournalsCount > 0) {
    decisions.push({
      id: "journals-pending",
      priority: "high",
      domain: "Accounting Approvals",
      title: `${books.draftJournalsCount + books.approvedJournalsCount} GL journal${books.draftJournalsCount + books.approvedJournalsCount === 1 ? "" : "s"} awaiting owner sign-off`,
      detail: `${books.draftJournalsCount} draft · ${books.approvedJournalsCount} approved awaiting execution.`,
      metricBadge: `${books.draftJournalsCount + books.approvedJournalsCount} journals`,
      href: "/admin/accounting",
      ctaLabel: "Approve journals",
    });
  }
  if (openComplaints.length > 0) {
    decisions.push({
      id: "open-complaints",
      priority: "high",
      domain: "Quality & Trust",
      title: `${openComplaints.length} open complaint${openComplaints.length === 1 ? "" : "s"} needing resolution`,
      detail: "Close learner escalations promptly and record the outcome in the audit trail.",
      metricBadge: `${openComplaints.length} open`,
      href: "/admin/complaints",
      ctaLabel: "Resolve",
    });
  }
  if (pendingPayrollRuns.length > 0) {
    decisions.push({
      id: "pending-payroll",
      priority: "medium",
      domain: "Payroll",
      title: `${pendingPayrollRuns.length} payroll run${pendingPayrollRuns.length === 1 ? "" : "s"} in progress`,
      detail: "Review statutory deductions, approve run, and post GL accrual/payment journals.",
      metricBadge: `${pendingPayrollRuns.length} open`,
      href: "/finance/payroll",
      ctaLabel: "Open payroll",
    });
  }
  if (openEnquiries.length > 0) {
    decisions.push({
      id: "open-enquiries",
      priority: "medium",
      domain: "Growth",
      title: `${openEnquiries.length} unanswered website enquir${openEnquiries.length === 1 ? "y" : "ies"}`,
      detail: "Fast founder response dramatically improves quote acceptance.",
      metricBadge: `${openEnquiries.length} open`,
      href: "/admin/enquiries",
      ctaLabel: "Reply now",
    });
  }
  if (books.missingClasses.length > 0) {
    decisions.push({
      id: "coa-missing",
      priority: "medium",
      domain: "Chart of Accounts",
      title: `Seed missing COA classes (${books.missingClasses.join(", ")})`,
      detail: `Your Chart of Accounts has ${books.activeReviewedCount} active reviewed accounts. Missing classes prevent full Balance Sheet / P&L posting.`,
      metricBadge: `${books.missingClasses.length} missing`,
      href: "/finance/accounting",
      ctaLabel: "Manage COA",
    });
  }
  if (!raw.providerStatus.email || !raw.providerStatus.whatsapp) {
    decisions.push({
      id: "notif-providers",
      priority: "medium",
      domain: "Notifications",
      title: "External Email / WhatsApp API keys not yet installed",
      detail: "In-App & Web Push are live. Email/WhatsApp currently use 1-click manual fallback links until verified provider credentials are added in Vercel.",
      metricBadge: "Fallback mode",
      href: "/admin/integrations",
      ctaLabel: "View integrations",
    });
  }
  if (raw.pushSubscriptionsCount === 0) {
    decisions.push({
      id: "push-subs",
      priority: "info",
      domain: "Device Alerts",
      title: "Enable real-time Web Push on founder devices",
      detail: "0 devices are subscribed to instant push alerts. Tap Enable Device Alerts inside Notifications so orders & proofs buzz your phone.",
      metricBadge: "0 devices",
      href: "/admin/notifications",
      ctaLabel: "Enable alerts",
    });
  }
  if (raw.employees.length === 0) {
    decisions.push({
      id: "seed-employees",
      priority: "info",
      domain: "HR & Payroll",
      title: "Register founders & staff in the Employee Register",
      detail: "Add or CSV-import your team to activate monthly payroll runs, downloadable payslips, and fixed-asset custodian linking.",
      metricBadge: "0 staff",
      href: "/finance/payroll",
      ctaLabel: "Add employees",
    });
  }
  if (raw.trackedBloggers.length === 0) {
    decisions.push({
      id: "add-bloggers",
      priority: "info",
      domain: "Blogger Intelligence",
      title: "Register partner bloggers & campus writers",
      detail: "Built-in detection already catches 45+ major platforms (Substack, Medium, WordPress, Ghost, TechZim, etc.). Add custom blog domains or generate tracked UTM links.",
      metricBadge: "Auto active",
      href: "/admin/analytics",
      ctaLabel: "Manage bloggers",
    });
  }

  // ── 12. "Every Corner of the App" Interconnected Matrix ─────────────────────
  const appCorners: AppCornerTile[] = [
    // Public Website
    {
      id: "pub-home",
      group: "Public Website",
      title: "Public Homepage",
      href: "/",
      description: "Live landing page, payment terms, founder intro & PWA install banner",
      primaryMetric: `${curPageviews.filter((e) => e.path === "/").length} views`,
      secondaryMetric: `${liveHumans5m.filter((s) => s.current_path === "/").length} online now`,
      status: "live",
      roles: "Public",
    },
    {
      id: "pub-services",
      group: "Public Website",
      title: "Services Catalogue",
      href: "/services",
      description: "Published academic guidance catalogue & service detail pages",
      primaryMetric: `${activeServices.length} active`,
      secondaryMetric: `${curPageviews.filter((e) => e.section_group === "services").length} views`,
      status: activeServices.length > 0 ? "healthy" : "setup",
      roles: "Public",
    },
    {
      id: "pub-resources",
      group: "Public Website",
      title: "Resources & Blog Guides",
      href: "/resources",
      description: "Editorial articles & guides (primary magnet for visiting bloggers)",
      primaryMetric: `${publishedPosts.length} published`,
      secondaryMetric: `${curPageviews.filter((e) => e.section_group === "resources_blog").length} views`,
      status: publishedPosts.length > 0 ? "healthy" : "setup",
      roles: "Public",
    },
    {
      id: "pub-ai",
      group: "Public Website",
      title: "AI Study Assistant",
      href: "/ai",
      description: "Interactive AI learning support & guidance page",
      primaryMetric: `${curPageviews.filter((e) => e.path === "/ai").length} views`,
      secondaryMetric: "Telemetry active",
      status: "live",
      roles: "Public",
    },
    {
      id: "pub-plag",
      group: "Public Website",
      title: "Similarity / Integrity Tool",
      href: "/plagiarism-checker",
      description: "Academic integrity & plagiarism guidance page",
      primaryMetric: `${curPageviews.filter((e) => e.path === "/plagiarism-checker").length} views`,
      secondaryMetric: "Integrity focus",
      status: "live",
      roles: "Public",
    },
    {
      id: "pub-contact",
      group: "Public Website",
      title: "Contact & Payments Info",
      href: "/contact",
      description: "Enquiry intake form, WhatsApp founder links & payment methods",
      primaryMetric: `${raw.enquiries.length} enquiries`,
      secondaryMetric: `${curPageviews.filter((e) => e.section_group === "conversion").length} views`,
      status: openEnquiries.length > 0 ? "action" : "healthy",
      roles: "Public",
    },
    {
      id: "pub-download",
      group: "Public Website",
      title: "Installable PWA App",
      href: "/download",
      description: "Android, iOS, Windows & macOS installable app page",
      primaryMetric: `${curPageviews.filter((e) => e.path === "/download").length} views`,
      secondaryMetric: `${raw.pushSubscriptionsCount} push devices`,
      status: "live",
      roles: "Public",
    },
    // Founder & Governance
    {
      id: "fnd-analytics",
      group: "Founder & Governance",
      title: "Live Traffic & Bloggers",
      href: "/admin/analytics",
      description: "Real-time presence radar, blogger detection & UTM link builder",
      primaryMetric: `${liveHumans5m.length} online`,
      secondaryMetric: `${uniqueBloggers} bloggers`,
      status: "live",
      roles: "Owner · Admin",
    },
    {
      id: "fnd-manage",
      group: "Founder & Governance",
      title: "Control Centre",
      href: "/admin/manage",
      description: "Unified management modules with revision locking & approvals",
      primaryMetric: `${raw.workspaceHistory.length} revisions`,
      secondaryMetric: `${enabledPermissions}/${totalPermissions} perms`,
      status: "healthy",
      roles: "Owner · Admin",
    },
    {
      id: "fnd-gov",
      group: "Founder & Governance",
      title: "Decisions & Launch",
      href: "/admin/governance",
      description: "Partnership decisions, launch readiness & formal sign-offs",
      primaryMetric: `${raw.workspaceDecisions.length} decisions`,
      secondaryMetric: `${pendingDecisions.length} pending`,
      status: pendingDecisions.length > 0 ? "action" : raw.workspaceDecisions.length > 0 ? "healthy" : "setup",
      roles: "Owner · Admin",
    },
    {
      id: "fnd-audit",
      group: "Founder & Governance",
      title: "Audit Trail",
      href: "/admin/audit-logs",
      description: "Immutable activity logs across admin, RBAC, payroll & ledger",
      primaryMetric: `${raw.auditLogs.length + raw.accountingAuditEvents.length} logs`,
      secondaryMetric: `${raw.workspaceHistory.length} history`,
      status: "healthy",
      roles: "Owner · Admin",
    },
    {
      id: "fnd-policies",
      group: "Founder & Governance",
      title: "Policies & Compliance",
      href: "/admin/policies",
      description: "Terms, privacy, academic integrity & user acknowledgements",
      primaryMetric: `${activePolicies.length} active`,
      secondaryMetric: `${raw.policyAcknowledgements.length} signed`,
      status: activePolicies.length >= 3 ? "healthy" : "setup",
      roles: "Owner · Admin",
    },
    {
      id: "fnd-integrations",
      group: "Founder & Governance",
      title: "Integrations & Providers",
      href: "/admin/integrations",
      description: "Web Push VAPID, Email, WhatsApp & external service status",
      primaryMetric: raw.providerStatus.webPush ? "Push live" : "Push off",
      secondaryMetric: raw.providerStatus.email && raw.providerStatus.whatsapp ? "All connected" : "Email/WA pending",
      status: raw.providerStatus.email && raw.providerStatus.whatsapp ? "healthy" : "setup",
      roles: "Owner · Admin",
    },
    {
      id: "fnd-settings",
      group: "Founder & Governance",
      title: "Workspace Settings",
      href: "/admin/settings",
      description: "Business profile, founder bios, contact numbers & SEO config",
      primaryMetric: "Configured",
      secondaryMetric: "Live DB-backed",
      status: "healthy",
      roles: "Owner · Admin",
    },
    // Operations & Academic
    {
      id: "ops-orders",
      group: "Operations & Academic",
      title: "Orders & File Vault",
      href: "/admin/orders",
      description: "Sequential ASP-ORD intake, assignments, deadlines & 50MB vault",
      primaryMetric: `${raw.orders.length} total`,
      secondaryMetric: `${ordersNeedingReview.length} need review`,
      status: sla.overdue > 0 || ordersNeedingReview.length > 0 ? "action" : "healthy",
      roles: "Owner · Admin",
    },
    {
      id: "ops-enquiries",
      group: "Operations & Academic",
      title: "Enquiries Inbox",
      href: "/admin/enquiries",
      description: "Inbound leads from /contact & manual logs — triage, assign, reply & convert",
      primaryMetric: `${raw.enquiries.length} total`,
      secondaryMetric: `${openEnquiries.length} open`,
      status: openEnquiries.length > 0 ? "action" : "healthy",
      roles: "Owner · Admin · Support",
    },
    {
      id: "ops-appointments",
      group: "Operations & Academic",
      title: "Appointments & Scheduling",
      href: "/admin/appointments",
      description: "Governed tutoring & coaching sessions — confirm slots, assign contacts & rules",
      primaryMetric: `${raw.appointments.length} total`,
      secondaryMetric: pendingAppointments.length > 0 ? `${pendingAppointments.length} pending` : `${upcomingAppointments.length} upcoming`,
      status: pendingAppointments.length > 0 ? "action" : "healthy",
      roles: "Owner · Admin · Operations · Tutors",
    },
    {
      id: "ops-complaints",
      group: "Operations & Academic",
      title: "Complaints & Escalations",
      href: "/admin/complaints",
      description: "Formal learner complaints, SLA resolution & integrity holds",
      primaryMetric: `${raw.complaints.length} total`,
      secondaryMetric: `${openComplaints.length} open`,
      status: openComplaints.length > 0 ? "action" : "healthy",
      roles: "Owner · Admin",
    },
    {
      id: "ops-services",
      group: "Operations & Academic",
      title: "Service Catalogue Admin",
      href: "/admin/services",
      description: "Create/edit services, categories, scope & published visibility",
      primaryMetric: `${raw.services.length} total`,
      secondaryMetric: `${activeServices.length} active`,
      status: "healthy",
      roles: "Owner · Admin",
    },
    {
      id: "ops-pricing",
      group: "Operations & Academic",
      title: "Pricing Rules",
      href: "/admin/pricing",
      description: "Versioned service pricing matrices, deposits & quote validity",
      primaryMetric: `${raw.pricingRules.length} rules`,
      secondaryMetric: "Versioned",
      status: raw.pricingRules.length > 0 ? "healthy" : "setup",
      roles: "Owner · Admin",
    },
    {
      id: "ops-content",
      group: "Operations & Academic",
      title: "Content & Blog Editor",
      href: "/admin/content",
      description: "Publish SEO articles, guides & resources to attract bloggers",
      primaryMetric: `${publishedPosts.length} live`,
      secondaryMetric: `${draftPosts.length} drafts`,
      status: publishedPosts.length > 0 ? "healthy" : "setup",
      roles: "Owner · Admin",
    },
    {
      id: "ops-testimonials",
      group: "Operations & Academic",
      title: "Testimonials & Reviews",
      href: "/admin/testimonials",
      description: "Manage published student feedback & placeholder disclosures",
      primaryMetric: `${verifiedTestimonials.length} verified`,
      secondaryMetric: `${placeholderTestimonials.length} placeholder`,
      status: placeholderTestimonials.length > 0 ? "setup" : "healthy",
      roles: "Owner · Admin",
    },
    {
      id: "ops-notifs",
      group: "Operations & Academic",
      title: "Notifications Centre",
      href: "/admin/notifications",
      description: "Multi-channel dispatch log (In-App, Web Push, Email, WhatsApp)",
      primaryMetric: `${raw.notificationDispatches.length} sent`,
      secondaryMetric: `${unreadNotifications} unread`,
      status: unreadNotifications > 0 ? "action" : "healthy",
      roles: "Owner · Admin",
    },
    // Finance & Accounting
    {
      id: "fin-home",
      group: "Finance & Accounting",
      title: "Finance Overview",
      href: "/finance",
      description: "Executive finance command centre, books status & quick links",
      primaryMetric: `${repCur} ${books.totalCashBalance.toLocaleString("en-US", { minimumFractionDigits: 0 })}`,
      secondaryMetric: `${passedConcepts}/${totalConcepts} checks`,
      status: books.booksInAgreement ? "healthy" : "action",
      roles: "Owner · Admin · Finance",
    },
    {
      id: "fin-quotes",
      group: "Finance & Accounting",
      title: "Quotes",
      href: "/finance/quotes",
      description: "Written formal quotes prior to engagement or payment",
      primaryMetric: `${raw.quotes.length} quotes`,
      secondaryMetric: `${repCur} ${totalQuotedValue.toLocaleString("en-US", { minimumFractionDigits: 0 })}`,
      status: "healthy",
      roles: "Owner · Admin · Finance",
    },
    {
      id: "fin-invoices",
      group: "Finance & Accounting",
      title: "Invoices & AR Aging",
      href: "/finance/invoices",
      description: "Issued invoices, deposit tracking & receivable aging",
      primaryMetric: `${raw.invoices.length} invoices`,
      secondaryMetric: `${overdueInvoices.length} overdue`,
      status: overdueInvoices.length > 0 ? "action" : "healthy",
      roles: "Owner · Admin · Finance",
    },
    {
      id: "fin-receipts",
      group: "Finance & Accounting",
      title: "Receipts & Payment Proofs",
      href: "/finance/receipts",
      description: "Official verified receipts & student ASP-PAY submissions",
      primaryMetric: `${validReceipts.length} receipts`,
      secondaryMetric: `${pendingPaymentSubmissions.length} pending proofs`,
      status: pendingPaymentSubmissions.length > 0 ? "action" : "healthy",
      roles: "Owner · Admin · Finance",
    },
    {
      id: "fin-expenses",
      group: "Finance & Accounting",
      title: "Expenses & Payables",
      href: "/finance/expenses",
      description: "Operating expenses, approvals & GL posting linkage",
      primaryMetric: `${validExpenses.length} expenses`,
      secondaryMetric: `${repCur} ${totalExpensesAll.toLocaleString("en-US", { minimumFractionDigits: 0 })}`,
      status: "healthy",
      roles: "Owner · Admin · Finance",
    },
    {
      id: "fin-acct",
      group: "Finance & Accounting",
      title: "Accounting & Owner Approvals",
      href: "/admin/accounting",
      description: "Chart of Accounts (Sub-Class), maker-checker journals & controls",
      primaryMetric: `${books.activeReviewedCount} accounts`,
      secondaryMetric: `${books.draftJournalsCount + books.approvedJournalsCount} pending`,
      status: books.draftJournalsCount + books.approvedJournalsCount > 0 || books.missingClasses.length > 0 ? "action" : "healthy",
      roles: "Owner · Finance",
    },
    {
      id: "fin-ledger",
      group: "Finance & Accounting",
      title: "General Ledger & Trial Balance",
      href: "/finance/ledger",
      description: "Double-entry ledger, Trial Balance & 11 IFRS/IAS checks",
      primaryMetric: `${books.postedJournalsCount} posted`,
      secondaryMetric: books.tbBalanced ? "Balanced" : "Variance",
      status: books.tbBalanced ? "healthy" : "action",
      roles: "Owner · Admin · Finance",
    },
    {
      id: "fin-bs",
      group: "Finance & Accounting",
      title: "Balance Sheet (IAS 1)",
      href: "/finance/balance-sheet",
      description: "Current vs Non-Current Assets, Liabilities, Equity & ratios",
      primaryMetric: `${repCur} ${books.totalAssets.toLocaleString("en-US", { minimumFractionDigits: 0 })}`,
      secondaryMetric: books.equationBalanced ? "A = L + E" : "Check",
      status: books.equationBalanced ? "healthy" : "action",
      roles: "Owner · Admin · Finance",
    },
    {
      id: "fin-cf",
      group: "Finance & Accounting",
      title: "Cash Flows (IAS 7)",
      href: "/finance/cash-flow",
      description: "Direct & indirect operating, investing, financing, FX & transfers",
      primaryMetric: `${repCur} ${books.closingCashComputed.toLocaleString("en-US", { minimumFractionDigits: 0 })}`,
      secondaryMetric: `${books.cashFlowItems.length} flows`,
      status: books.cashFlowBalanced ? "healthy" : "action",
      roles: "Owner · Admin · Finance",
    },
    {
      id: "fin-eq",
      group: "Finance & Accounting",
      title: "Changes in Equity (IAS 1)",
      href: "/finance/equity",
      description: "Full partner capital, drawings & retained earnings roll-forward",
      primaryMetric: `${repCur} ${books.closingEquityTotal.toLocaleString("en-US", { minimumFractionDigits: 0 })}`,
      secondaryMetric: books.equityBalanced ? "Reconciled" : "Check",
      status: books.equityBalanced ? "healthy" : "action",
      roles: "Owner · Admin · Finance",
    },
    {
      id: "fin-recon",
      group: "Finance & Accounting",
      title: "Bank Reconciliation",
      href: "/finance/reconciliation",
      description: "Bank & mobile-wallet statement matching with FX translation",
      primaryMetric: `${raw.accountingReconciliations.length} statements`,
      secondaryMetric: `${books.closedPeriodsCount} closed mo`,
      status: "healthy",
      roles: "Owner · Admin · Finance",
    },
    {
      id: "fin-reports",
      group: "Finance & Accounting",
      title: "Reports & Multi-Format Exports",
      href: "/finance/reports",
      description: "Board-ready financial statements (PDF, XLSX, CSV, JSON, HTML)",
      primaryMetric: "All formats",
      secondaryMetric: "IAS/IFRS",
      status: "healthy",
      roles: "Owner · Admin · Finance",
    },
    // People, HR & Assets
    {
      id: "hr-users",
      group: "People, HR & Assets",
      title: "People & 20-Role Access Matrix",
      href: "/admin/users",
      description: "Registered profiles, role assignments & 114-cell RBAC matrix",
      primaryMetric: `${raw.profiles.length} profiles`,
      secondaryMetric: `${enabledPermissions} active perms`,
      status: "healthy",
      roles: "Owner · Admin",
    },
    {
      id: "hr-payroll",
      group: "People, HR & Assets",
      title: "Monthly Payroll & Employees",
      href: "/finance/payroll",
      description: "Employee register, ZIMRA/NSSA deductions, payslips & GL journals",
      primaryMetric: `${raw.employees.length} staff`,
      secondaryMetric: `${nonVoidPayrollRuns.length} runs`,
      status: pendingPayrollRuns.length > 0 ? "action" : raw.employees.length > 0 ? "healthy" : "setup",
      roles: "Owner · Admin · Finance · HR",
    },
    {
      id: "hr-assets",
      group: "People, HR & Assets",
      title: "Fixed & Business Asset Register",
      href: "/finance/assets",
      description: "Current/Non-Current assets, IAS 16 depreciation, CSV/PDF/XLSX",
      primaryMetric: `${activeAssets.length} assets`,
      secondaryMetric: `NBV ${repCur} ${assetTotalNbv.toLocaleString("en-US", { minimumFractionDigits: 0 })}`,
      status: assetUnlinkedGl > 0 ? "action" : activeAssets.length > 0 ? "healthy" : "setup",
      roles: "Owner · Admin · Finance · Ops",
    },
    // Other Workspaces & Tools
    {
      id: "ws-student",
      group: "Workspaces & Tools",
      title: "Student Portal",
      href: "/dashboard",
      description: "Learner orders, 50MB file vault, messages, invoices & bookings",
      primaryMetric: `${roleCountMap.get("student") || 0} students`,
      secondaryMetric: `${raw.orderFiles.length} files (${formatBytes(vaultBytes)})`,
      status: "live",
      roles: "Students",
    },
    {
      id: "ws-tutor",
      group: "Workspaces & Tools",
      title: "Tutor / Editor / Researcher Desk",
      href: "/tutor",
      description: "Assigned cases, schedule, time logs & escalations",
      primaryMetric: `${raw.assignments.length} assigned`,
      secondaryMetric: `${roundHalfUp(totalLoggedMinutes / 60, 1)}h logged`,
      status: "live",
      roles: "Tutor · Editor · Researcher",
    },
    {
      id: "ws-reviewer",
      group: "Workspaces & Tools",
      title: "Quality Reviewer Queue",
      href: "/reviewer",
      description: "Independent peer review decisions & academic integrity gates",
      primaryMetric: `${raw.reviews.length} reviews`,
      secondaryMetric: `${approvedReviews} approved`,
      status: "live",
      roles: "Reviewer · QA",
    },
    {
      id: "ws-employee",
      group: "Workspaces & Tools",
      title: "Employee Workspace & Payslips",
      href: "/manage",
      description: "Delegated department controls & self-service PDF payslips",
      primaryMetric: `${linkedEmployees.length} linked`,
      secondaryMetric: "20 roles supported",
      status: "live",
      roles: "All staff roles",
    },
  ];

  // ── 13. Unified Live Event Stream ────────────────────────────────────────────
  const unifiedEvents: UnifiedEvent[] = [];

  for (const ev of raw.visitEvents.slice(0, 60)) {
    if (!includeBots && ev.is_bot) continue;
    if (ev.event_type === "conversion") {
      unifiedEvents.push({
        id: `conv-${ev.id}`,
        timestamp: ev.created_at,
        category: "conversion",
        title: `CTA click: ${ev.action_label || ev.action_target || "Conversion"}`,
        subtitle: `${ev.path} · ${ev.city ? `${ev.city}, ` : ""}${ev.country_name || ev.country_code || "Web"} · ${ev.device_type}`,
        badge: ev.is_blogger ? `Blogger · ${ev.blogger_platform || "Editorial"}` : CHANNEL_META[(ev.traffic_channel as TrafficChannel) || "direct"]?.short || "Web",
        href: "/admin/analytics",
      });
    } else if (ev.is_blogger) {
      unifiedEvents.push({
        id: `blog-${ev.id}`,
        timestamp: ev.created_at,
        category: "blogger",
        title: `Blogger visit via ${ev.blogger_platform || ev.referrer_domain || "Editorial"}`,
        subtitle: `Landed on ${ev.path} · ${ev.blogger_signal || "verified signal"}${ev.city ? ` · ${ev.city}` : ""}${ev.country_code ? ` (${ev.country_code})` : ""}`,
        badge: ev.blogger_confidence === "verified" ? "Verified Blogger" : ev.blogger_confidence === "bot_reader" ? "RSS Reader" : "Likely Blog",
        href: "/admin/analytics",
      });
    } else if (matchesScope(ev.section_group)) {
      unifiedEvents.push({
        id: `vis-${ev.id}`,
        timestamp: ev.created_at,
        category: "visit",
        title: `Visited ${ev.path}`,
        subtitle: `${ev.referrer_domain ? `from ${ev.referrer_domain}` : "Direct"} · ${ev.city ? `${ev.city}, ` : ""}${ev.country_name || ev.country_code || "Unknown"} · ${ev.browser_family || ev.device_type}`,
        badge: CHANNEL_META[(ev.traffic_channel as TrafficChannel) || "direct"]?.short || "Direct",
        href: "/admin/analytics",
      });
    }
  }

  for (const o of raw.orders.slice(0, 20)) {
    unifiedEvents.push({
      id: `ord-${o.id}`,
      timestamp: o.created_at,
      category: "order",
      title: `Order ${o.order_code || String(o.id).slice(0, 8)} · ${o.subject || "Learning request"}`,
      subtitle: `${o.student_full_name || "Student"}${o.academic_level ? ` · ${o.academic_level}` : ""}`,
      badge: String(o.status || "submitted").replace(/_/g, " "),
      href: "/admin/orders",
    });
  }

  for (const e of raw.enquiries.slice(0, 15)) {
    unifiedEvents.push({
      id: `enq-${e.id}`,
      timestamp: e.created_at,
      category: "enquiry",
      title: `Enquiry: ${e.subject || "General message"}`,
      subtitle: `${e.name || "Visitor"}${e.email ? ` · ${e.email}` : ""}`,
      badge: String(e.status || "new"),
      href: "/admin/enquiries",
    });
  }

  for (const ps of raw.paymentSubmissions.slice(0, 15)) {
    unifiedEvents.push({
      id: `pay-${ps.id}`,
      timestamp: ps.created_at,
      category: "finance",
      title: `Payment proof ${ps.submission_code || ""}: ${ps.currency || repCur} ${num(ps.amount).toFixed(2)}`,
      subtitle: `${ps.student_full_name || "Student"} · ${ps.method || "Transfer"} · Ref ${ps.transaction_reference || "—"}`,
      badge: String(ps.status || "pending"),
      href: "/finance/receipts",
    });
  }

  for (const j of raw.accountingJournals.slice(0, 15)) {
    unifiedEvents.push({
      id: `jnl-${j.id}`,
      timestamp: j.created_at || j.entry_date,
      category: "finance",
      title: `Journal ${j.journal_no}: ${j.narration}`,
      subtitle: `${j.source_entity || "manual"} · ${j.currency}`,
      badge: String(j.status || "draft"),
      href: "/finance/ledger",
    });
  }

  for (const pr of raw.payrollRuns.slice(0, 10)) {
    unifiedEvents.push({
      id: `pr-${pr.id}`,
      timestamp: pr.updated_at || pr.created_at,
      category: "payroll",
      title: `Payroll ${pr.run_code || pr.period_month}: ${pr.title || pr.period_month}`,
      subtitle: `${num(pr.employee_count)} staff · Net ${pr.currency || repCur} ${num(pr.total_net).toFixed(2)}`,
      badge: String(pr.status || "draft"),
      href: "/finance/payroll",
    });
  }

  for (const nd of raw.notificationDispatches.slice(0, 15)) {
    unifiedEvents.push({
      id: `nd-${nd.id}`,
      timestamp: nd.created_at,
      category: "alert",
      title: `Dispatch (${nd.channel}): ${nd.subject || nd.event_type || "Notification"}`,
      subtitle: `${nd.recipient_label || "Recipient"}${nd.order_code ? ` · ${nd.order_code}` : ""}`,
      badge: String(nd.status || "sent"),
      href: "/admin/notifications",
    });
  }

  for (const a of raw.auditLogs.slice(0, 15)) {
    unifiedEvents.push({
      id: `aud-${a.id}`,
      timestamp: a.created_at,
      category: "audit",
      title: String(a.action || "audit_event").replace(/_/g, " "),
      subtitle: `${a.entity_type || "system"}${a.entity_id ? ` · ${String(a.entity_id).slice(0, 12)}` : ""}`,
      badge: "Audit",
      href: "/admin/audit-logs",
    });
  }

  for (const h of raw.workspaceHistory.slice(0, 15)) {
    unifiedEvents.push({
      id: `wh-${h.id}`,
      timestamp: h.created_at,
      category: "audit",
      title: `${String(h.action || "updated").replace(/_/g, " ")} · ${h.entity || "workspace"}`,
      subtitle: h.record_id ? `Record ${String(h.record_id).slice(0, 14)}` : "Control centre revision",
      badge: "Revision",
      href: "/admin/manage",
    });
  }

  unifiedEvents.sort((a, b) => parseMs(b.timestamp) - parseMs(a.timestamp));

  // ── Tracked Blogger domain performance stats ─────────────────────────────────
  const trackedBloggerStats = raw.trackedBloggers.map((tb) => {
    const dom = tb.domain.toLowerCase();
    const utm = (tb.utm_tag || "").toLowerCase();
    const matched = sessions.filter(
      (s) =>
        (s.referrerDomain && (s.referrerDomain === dom || s.referrerDomain.endsWith(`.${dom}`))) ||
        (utm && s.bloggerSignal?.toLowerCase().includes(utm)),
    );
    const liveNow = liveBloggers5m.filter(
      (s) =>
        (s.referrer_domain && (s.referrer_domain === dom || s.referrer_domain.endsWith(`.${dom}`))) ||
        (utm && (s.utm_source || "").toLowerCase() === utm),
    ).length;
    return {
      ...tb,
      liveNow,
      sessions: matched.length,
      uniqueVisitors: new Set(matched.map((m) => m.visitorId)).size,
      pageviews: matched.reduce((s, m) => s + m.pageviews, 0),
      conversions: matched.reduce((s, m) => s + m.conversions, 0),
      avgDuration: matched.length ? Math.round(matched.reduce((s, m) => s + m.maxEngagement, 0) / matched.length) : 0,
    };
  });

  return {
    windowLabel: win.label,
    reportingCurrency: repCur,
    live: {
      humansOnline5m: liveHumans5m.length,
      bloggersOnline5m: liveBloggers5m.length,
      rssReadersOnline5m: liveRssReaders5m.length,
      staffInWorkspace5m: liveWorkspaceStaff5m.length,
      botsOnline5m: liveBots5m.length,
      humansOnline15m: liveHumans15m.length,
      bloggersOnline15m: liveBloggers15m.length,
      activeSessionsList: [...allLive5m]
        .filter((s) => (includeBots ? true : !s.is_bot) && matchesScope(s.section_group))
        .sort((a, b) => parseMs(b.last_seen_at) - parseMs(a.last_seen_at)),
      activeBloggersList: [...liveBloggers5m].sort((a, b) => parseMs(b.last_seen_at) - parseMs(a.last_seen_at)),
    },
    deltas: {
      visitors: computeDelta(uniqueVisitors, prevUniqueVisitors),
      pageviews: computeDelta(curPageviews.length, prevPageviews.length),
      bloggers: computeDelta(uniqueBloggers, prevUniqueBloggers),
      conversions: computeDelta(curConversions.length, prevConversions.length),
      orders: computeDelta(curOrders.length, prevOrders.length),
      enquiries: computeDelta(curEnquiries.length, prevEnquiries.length),
      signups: computeDelta(curSignups.length, prevSignups.length),
      receipts: computeDelta(curReceiptsSum, prevReceiptsSum),
      expenses: computeDelta(curExpensesSum, prevExpensesSum),
    },
    traffic: {
      totalSessions: sessions.length,
      totalPageviews: curPageviews.length,
      uniqueVisitors,
      newVisitors,
      returningVisitors,
      totalConversions: curConversions.length,
      avgSessionDuration,
      avgScrollDepth,
      pagesPerSession,
      bounceRate,
      resourcesReaders: sessions.filter((s) => s.readResources).length,
      channelBreakdown,
      topPages,
      topReferrers,
      geoCountries,
      geoCities,
      deviceMix,
      browserMix,
      osMix,
      ctaClicks,
      botEventsCount: botEventsInWindow.length,
      botBreakdown,
      heatmap,
      bloggerHeatmap,
      heatmapMax,
      peakSlot,
    },
    bloggers: {
      totalSessions: bloggerSessions.length,
      uniqueBloggers,
      pageviews: bloggerPageviews,
      conversions: bloggerConversions,
      verifiedSessions: verifiedBloggerSessions,
      likelySessions: likelyBloggerSessions,
      rssReaderHits: readerBotBloggerCount,
      avgDuration: avgBloggerDuration,
      avgScroll: avgBloggerScroll,
      conversionRate: bloggerConversionRate,
      generalConversionRate,
      sharePct: bloggerSharePct,
      platforms: bloggerPlatforms,
      landingPages: bloggerLandingPages,
      recentVisits: recentBloggerVisits,
      trackedDomains: trackedBloggerStats,
    },
    finance: {
      books,
      passedConcepts,
      totalConcepts,
      totalQuotes: raw.quotes.length,
      acceptedQuotes: acceptedQuotes.length,
      totalQuotedValue,
      quoteAcceptanceRate,
      avgQuoteValue,
      totalInvoices: raw.invoices.length,
      paidInvoicesCount: paidInvoices.length,
      openInvoicesCount: openInvoices.length,
      overdueInvoicesCount: overdueInvoices.length,
      totalInvoiced,
      totalOutstandingAR,
      totalOverdueAR,
      arAging,
      totalReceiptsCount: validReceipts.length,
      totalReceiptsAll,
      curReceiptsSum,
      collectionRate,
      receiptMethods,
      pendingPaymentSubmissionsCount: pendingPaymentSubmissions.length,
      pendingPaymentSum,
      totalExpensesCount: validExpenses.length,
      totalExpensesAll,
      curExpensesSum,
      expenseCategories,
      totalRefunds,
      totalCreditNotes,
      avgOrderValue,
      monthlyBurnRate,
      cashRunwayMonths,
      netMarginPct,
      payrollToRevenuePct,
      reconciliationsCount: raw.accountingReconciliations.length,
    },
    assets: {
      totalCount: raw.fixedAssets.length,
      activeCount: activeAssets.length,
      currentCount: assetCurrentCount,
      nonCurrentCount: assetNonCurrentCount,
      totalCost: assetTotalCost,
      totalAccDepr: assetTotalAccDepr,
      totalNbv: assetTotalNbv,
      monthlyDeprRunRate: assetMonthlyDepr,
      conditionMix: assetConditionMix,
      unlinkedGlCount: assetUnlinkedGl,
    },
    operations: {
      totalOrders: raw.orders.length,
      windowOrders: curOrders.length,
      activeOrdersCount: activeOrders.length,
      completedOrdersCount: completedOrders.length,
      ordersNeedingReviewCount: ordersNeedingReview.length,
      unassignedOrdersCount: unassignedOrders.length,
      flaggedOrdersCount: flaggedOrders.length,
      orderStatusMix,
      sla,
      serviceDemand,
      academicLevelMix,
      totalLoggedHours: roundHalfUp(totalLoggedMinutes / 60, 1),
      tutorWorkload,
      totalEnquiries: raw.enquiries.length,
      windowEnquiries: curEnquiries.length,
      openEnquiriesCount: openEnquiries.length,
      totalComplaints: raw.complaints.length,
      openComplaintsCount: openComplaints.length,
      totalAppointments: raw.appointments.length,
      upcomingAppointmentsCount: upcomingAppointments.length,
      totalMilestones: raw.milestones.length,
      completedMilestones,
      milestoneRate,
      vaultFilesCount: raw.orderFiles.length,
      vaultBytes,
      vaultDeliverables,
      totalMessages: raw.messages.length,
      unreadMessages,
      totalReviews: raw.reviews.length,
      approvedReviews,
    },
    people: {
      totalProfiles: raw.profiles.length,
      activeProfilesCount: activeProfiles.length,
      suspendedProfilesCount: suspendedProfiles.length,
      windowSignups: curSignups.length,
      roleDistribution,
      roleCategoryCounts,
      profileCountries,
      profileInstitutions,
      totalEmployees: raw.employees.length,
      activeEmployeesCount: activeEmployees.length,
      linkedEmployeesCount: linkedEmployees.length,
      employeeDepartments,
      totalBasePayrollMonthly,
      payrollRunsCount: nonVoidPayrollRuns.length,
      pendingPayrollRunsCount: pendingPayrollRuns.length,
      totalPayrollGross,
      totalPayrollNet,
      totalPayrollCtc,
      totalPayrollStatutory,
      latestPayrollMonth: latestActivePayroll?.period_month || null,
      latestPayrollCtc,
      enabledPermissions,
      totalPermissions,
    },
    contentAndGov: {
      totalServices: raw.services.length,
      activeServicesCount: activeServices.length,
      pricingRulesCount: raw.pricingRules.length,
      totalPosts: raw.contentPosts.length,
      publishedPostsCount: publishedPosts.length,
      draftPostsCount: draftPosts.length,
      activeFaqsCount: activeFaqs.length,
      totalTestimonials: raw.testimonials.length,
      verifiedTestimonialsCount: verifiedTestimonials.length,
      placeholderTestimonialsCount: placeholderTestimonials.length,
      avgTestimonialRating,
      totalNotifications: raw.notifications.length,
      unreadNotifications,
      totalDispatches: raw.notificationDispatches.length,
      dispatchByChannel,
      pushSubscriptionsCount: raw.pushSubscriptionsCount,
      activePoliciesCount: activePolicies.length,
      policyAcknowledgementsCount: raw.policyAcknowledgements.length,
      decisionsCount: raw.workspaceDecisions.length,
      approvedDecisionsCount: approvedDecisions.length,
      pendingDecisionsCount: pendingDecisions.length,
      auditLogsCount: raw.auditLogs.length,
      workspaceHistoryCount: raw.workspaceHistory.length,
      accountingAuditCount: raw.accountingAuditEvents.length,
    },
    buckets,
    forecasts,
    anomalies,
    concentration: {
      traffic: trafficConcentration,
      bloggers: bloggerConcentration,
      services: serviceConcentration,
    },
    funnelSteps,
    health: {
      overallScore: overallHealthScore,
      pillars: healthPillars,
    },
    decisions,
    appCorners,
    unifiedEvents: unifiedEvents.slice(0, 80),
  };
}

export type FounderAnalyticsSummary = ReturnType<typeof computeFounderAnalytics>;
