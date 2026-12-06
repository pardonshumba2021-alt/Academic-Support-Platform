"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Filter,
  Globe,
  Grid,
  Layers,
  Link2,
  Mail,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  Rss,
  Search,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ROLE_CATALOG } from "@/lib/constants/roles";
import {
  CHANNEL_META,
  classifyTraffic,
  type TrafficChannel,
} from "@/lib/analytics/blogger-detector";
import {
  computeFounderAnalytics,
  formatBytes,
  formatDuration,
  type AppCornerTile,
  type DateRangeKey,
  type DeltaMetric,
  type FounderRawPayload,
  type TrackedBloggerDomainRow,
  type TrafficScope,
  type UnifiedEvent,
} from "@/lib/analytics/founder-engine";
import {
  ActivityHeatmapSvg,
  DonutChartSvg,
  FunnelChart,
  HealthRadarSvg,
  HorizontalBarList,
  MultiSeriesTrendChart,
  type TrendSeriesDef,
} from "@/components/workspace/FounderCharts";
import {
  downloadCsv,
  downloadJson,
  downloadXlsx,
  openPrintableDocument,
  shareViaEmail,
  shareViaWhatsApp,
  type XlsxSheet,
} from "@/lib/documents/export";

export type FounderTabKey =
  | "overview"
  | "traffic"
  | "finance"
  | "operations"
  | "people"
  | "governance"
  | "forecast"
  | "corners"
  | "stream";

const REALTIME_TABLES = [
  "site_active_sessions",
  "site_visit_events",
  "tracked_blogger_domains",
  "orders",
  "enquiries",
  "profiles",
  "quotes",
  "invoices",
  "receipts",
  "expenses",
  "payment_submissions",
  "accounting_journals",
  "employees",
  "payroll_runs",
  "fixed_assets",
  "complaints",
  "appointments",
  "messages",
  "notifications",
  "notification_dispatches",
  "order_files",
  "workspace_decisions",
];

const RANGE_OPTIONS: { key: DateRangeKey; label: string }[] = [
  { key: "24h", label: "24H" },
  { key: "7d", label: "7D" },
  { key: "30d", label: "30D" },
  { key: "90d", label: "90D" },
  { key: "365d", label: "1Y" },
  { key: "all", label: "ALL" },
];

const TAB_ITEMS: { key: FounderTabKey; label: string; shortLabel: string }[] = [
  { key: "overview", label: "Executive Overview", shortLabel: "Overview" },
  { key: "traffic", label: "Live Traffic & Bloggers", shortLabel: "Bloggers & Live" },
  { key: "finance", label: "Financial & IFRS", shortLabel: "Finance" },
  { key: "operations", label: "Operations & SLA", shortLabel: "Operations" },
  { key: "people", label: "People, Payroll & Assets", shortLabel: "People & Assets" },
  { key: "governance", label: "Governance & Comms", shortLabel: "Governance" },
  { key: "forecast", label: "Predictive & Simulator", shortLabel: "Forecast" },
  { key: "corners", label: "Every Corner", shortLabel: "App Map" },
  { key: "stream", label: "Live Event Stream", shortLabel: "Stream" },
];

const TREND_SERIES: TrendSeriesDef[] = [
  { key: "uniqueVisitors", label: "Visitors", color: "#8dd5c3" },
  { key: "uniqueBloggers", label: "Bloggers", color: "#d5bb83" },
  { key: "pageviews", label: "Pageviews", color: "#7ea8f8" },
  { key: "conversions", label: "CTA Clicks", color: "#f4b97f" },
  { key: "orders", label: "Orders", color: "#c09cf5" },
  { key: "enquiries", label: "Enquiries", color: "#57d1e8" },
  { key: "receiptsAmount", label: "Receipts", color: "#68e1b6", isCurrency: true },
  { key: "expensesAmount", label: "Expenses", color: "#f1a6a6", isCurrency: true },
];

const LANDING_PATHS = [
  { path: "/", label: "Homepage (/)" },
  { path: "/resources", label: "Blog & Resources (/resources)" },
  { path: "/services", label: "Services Directory (/services)" },
  { path: "/contact", label: "Contact & Quote (/contact)" },
  { path: "/register", label: "Student Registration (/register)" },
  { path: "/ai", label: "AI Assistant (/ai)" },
  { path: "/download", label: "Install App / PWA (/download)" },
  { path: "/payments", label: "Payment Methods (/payments)" },
  { path: "/integrity-policy", label: "Academic Integrity (/integrity-policy)" },
  { path: "/founders", label: "Founders & About (/founders)" },
];

const ORDER_STATUS_COLORS: Record<string, string> = {
  submitted: "#7ea8f8",
  under_review: "#d5bb83",
  awaiting_review: "#f4b97f",
  quoted: "#57d1e8",
  approved: "#9be2cb",
  in_progress: "#c09cf5",
  completed: "#8dd5c3",
  delivered: "#68e1b6",
  cancelled: "#64748b",
  paused_integrity: "#f1a6a6",
};

function fmtMoney(val: number, cur = "USD"): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `${cur} ${safe.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtCompactMoney(val: number, cur = "USD"): string {
  const safe = Number.isFinite(val) ? val : 0;
  if (Math.abs(safe) >= 1_000_000) return `${cur} ${(safe / 1_000_000).toFixed(2)}M`;
  if (Math.abs(safe) >= 10_000) return `${cur} ${(safe / 1_000).toFixed(1)}k`;
  return `${cur} ${safe.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtAgo(iso: string, nowMs: number): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "—";
  const sec = Math.max(0, Math.round((nowMs - t) / 1000));
  if (sec < 10) return "just now";
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

function DeltaBadge({ delta, inverse = false }: { delta: DeltaMetric; inverse?: boolean }) {
  if (delta.trend === "flat") {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-slate-300 tabular-nums">
        {delta.label}
      </span>
    );
  }
  if (delta.trend === "new") {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#7ea8f8]/20 px-2 py-0.5 text-[10px] font-semibold text-[#b4ceff]">
        NEW
      </span>
    );
  }
  const positive = inverse ? delta.trend === "down" : delta.trend === "up";
  return (
    <span
      className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums"
      style={{
        background: positive ? "rgba(141,213,195,0.14)" : "rgba(241,166,166,0.14)",
        color: positive ? "#8dd5c3" : "#f1a6a6",
      }}
    >
      {delta.trend === "up" ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {delta.label}
    </span>
  );
}

function ConfidenceBadge({ level }: { level: string | null | undefined }) {
  if (level === "verified") {
    return (
      <span className="rounded-full bg-[#d5bb83]/20 px-2 py-0.5 text-[10px] font-semibold text-[#f1d9a0]">
        Verified
      </span>
    );
  }
  if (level === "likely") {
    return (
      <span className="rounded-full bg-[#c09cf5]/20 px-2 py-0.5 text-[10px] font-semibold text-[#d7bfff]">
        Likely Blog
      </span>
    );
  }
  if (level === "bot_reader") {
    return (
      <span className="rounded-full bg-[#57d1e8]/20 px-2 py-0.5 text-[10px] font-semibold text-[#8ce8f7]">
        RSS / Feed Reader
      </span>
    );
  }
  return <span className="text-[10px] text-slate-500">—</span>;
}

export default function FounderLiveDashboard({
  initialData,
  initialTab = "overview",
}: {
  initialData: FounderRawPayload;
  initialTab?: FounderTabKey;
}) {
  const [payload, setPayload] = useState<FounderRawPayload>(initialData);
  const [tab, setTab] = useState<FounderTabKey>(initialTab);
  const [range, setRange] = useState<DateRangeKey>("30d");
  const [trafficScope, setTrafficScope] = useState<TrafficScope>("public");
  const [includeBots, setIncludeBots] = useState<boolean>(false);
  const [autoLive, setAutoLive] = useState<boolean>(true);
  const [channelState, setChannelState] = useState<"connecting" | "live" | "polling">("connecting");
  const realtimeStatus: "connecting" | "live" | "polling" | "paused" = autoLive ? channelState : "paused";
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [livePulseCount, setLivePulseCount] = useState<number>(0);
  const [lastTriggerTable, setLastTriggerTable] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => new Date(initialData.generatedAt).getTime() || Date.now());
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  // Interactive chart & filter states
  const [activeTrendKeys, setActiveTrendKeys] = useState<TrendSeriesDef["key"][]>([
    "uniqueVisitors",
    "uniqueBloggers",
    "pageviews",
    "orders",
  ]);
  const [showMovingAvg, setShowMovingAvg] = useState<boolean>(true);
  const [heatmapMode, setHeatmapMode] = useState<"all" | "bloggers">("all");
  const [sessionFilter, setSessionFilter] = useState<"all" | "bloggers" | "public" | "staff" | "bots">("all");
  const [sessionWindow, setSessionWindow] = useState<"5m" | "30m" | "24h">("30m");

  // Tracked Blogger Registry form state
  const [blogDomain, setBlogDomain] = useState("");
  const [blogName, setBlogName] = useState("");
  const [blogCategory, setBlogCategory] = useState("Education Blogger");
  const [blogHandle, setBlogHandle] = useState("");
  const [blogUtmTag, setBlogUtmTag] = useState("");
  const [blogNotes, setBlogNotes] = useState("");
  const [blogSaving, setBlogSaving] = useState(false);

  // Blogger UTM Link Builder state
  const [utmPath, setUtmPath] = useState("/");
  const [utmBloggerSlug, setUtmBloggerSlug] = useState("campus_diary_zw");
  const [utmCampaign, setUtmCampaign] = useState("semester_launch_2026");
  const [copiedUrl, setCopiedUrl] = useState(false);

  // App Corner Map filters
  const [cornerQuery, setCornerQuery] = useState("");
  const [cornerGroup, setCornerGroup] = useState<string>("All");

  // Event Stream filters
  const [streamKind, setStreamKind] = useState<string>("all");
  const [streamQuery, setStreamQuery] = useState("");

  // What-If Scenario Simulator (explicitly tagged as simulation, seeded from live catalog average)
  const defaultAvgOrder = (() => {
    const prices = initialData.services.map((s) => Number(s.price_amount || 0)).filter((p) => p > 0);
    return prices.length > 0 ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : 45;
  })();
  const [simBloggers, setSimBloggers] = useState<number>(8);
  const [simVisitsPerBlogger, setSimVisitsPerBlogger] = useState<number>(180);
  const [simConvPct, setSimConvPct] = useState<number>(3.0);
  const [simAvgOrder, setSimAvgOrder] = useState<number>(defaultAvgOrder);
  const [simCostPerBlogger, setSimCostPerBlogger] = useState<number>(20);

  const debounceRef = useRef<number | null>(null);
  const refreshingRef = useRef<boolean>(false);

  const showToast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  const refreshData = useCallback(async (reason?: string) => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/analytics/founder", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      if (res.ok) {
        const next: FounderRawPayload = await res.json();
        setPayload(next);
        setNowTick(Date.now());
        if (reason) setLastTriggerTable(reason);
      }
    } catch {
      // Preserve last live snapshot on transient offline error
    } finally {
      refreshingRef.current = false;
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNowTick(Date.now()), 10_000);
    return () => window.clearInterval(t);
  }, []);

  // Live Supabase Realtime WebSocket across all 22 published tables + 25s fallback poll
  useEffect(() => {
    if (!autoLive) {
      return;
    }

    const supabase = createClient();
    const channel = supabase.channel("asp-founder-live-cockpit");

    const scheduleRefresh = (table: string) => {
      setLivePulseCount((c) => c + 1);
      setLastTriggerTable(table);
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => {
        void refreshData(table);
      }, 1400);
    };

    for (const table of REALTIME_TABLES) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => scheduleRefresh(table));
    }

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") setChannelState("live");
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        setChannelState("polling");
      }
    });

    const fallbackPoll = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshData();
    }, 25_000);

    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      window.clearInterval(fallbackPoll);
      void supabase.removeChannel(channel);
    };
  }, [autoLive, refreshData]);

  // Deterministic analytics summary computed strictly from real live PostgreSQL data
  const effectiveNowMs = Math.max(nowTick, new Date(payload.generatedAt).getTime() || nowTick);
  const stats = computeFounderAnalytics(payload, {
    range,
    trafficScope,
    includeBots,
    nowIso: new Date(effectiveNowMs).toISOString(),
  });

  const cur = stats.reportingCurrency || "USD";
  const books = stats.finance.books;
  const rangeTag = range === "365d" ? "1Y" : range.toUpperCase();

  const toggleTrendKey = (key: TrendSeriesDef["key"]) => {
    setActiveTrendKeys((prev) =>
      prev.includes(key) ? (prev.length > 1 ? prev.filter((k) => k !== key) : prev) : [...prev, key],
    );
  };

  // Partner Blogger Registry CRUD via SECURITY DEFINER RPCs
  const handleSaveBlogger = async (override?: { domain: string; name?: string; category?: string }) => {
    const dom = (override?.domain ?? blogDomain).trim();
    const nm = (override?.name ?? blogName).trim();
    if (!dom) {
      showToast("Enter a blogger domain (e.g. campusinsights.co.zw)", "err");
      return;
    }
    setBlogSaving(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("workspace_save_blogger_domain", {
        p_payload: {
          domain: dom,
          blogger_name: nm || dom,
          category: override?.category ?? blogCategory,
          contact_handle: override ? "" : blogHandle,
          utm_tag: override ? "" : blogUtmTag,
          notes: override ? "Promoted from live referrer table" : blogNotes,
          is_active: true,
        },
      });
      if (error) {
        showToast(error.message || "Could not save blogger domain", "err");
      } else {
        const reclass = Number((data as Record<string, any>)?.reclassified_events || 0);
        showToast(
          reclass > 0
            ? `Saved ${dom} & reclassified ${reclass} historical visit(s) as verified blogger traffic.`
            : `Saved ${dom} to verified blogger registry.`,
          "ok",
        );
        if (!override) {
          setBlogDomain("");
          setBlogName("");
          setBlogHandle("");
          setBlogUtmTag("");
          setBlogNotes("");
        }
        await refreshData("tracked_blogger_domains");
      }
    } catch {
      showToast("Network error saving blogger domain", "err");
    } finally {
      setBlogSaving(false);
    }
  };

  const handleDeleteBlogger = async (row: TrackedBloggerDomainRow) => {
    if (!window.confirm(`Remove "${row.domain}" from the verified blogger registry?`)) return;
    setBlogSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("workspace_delete_blogger_domain", { p_id: row.id });
      if (error) showToast(error.message || "Could not remove domain", "err");
      else {
        showToast(`Removed ${row.domain} from blogger registry.`, "ok");
        await refreshData("tracked_blogger_domains");
      }
    } finally {
      setBlogSaving(false);
    }
  };

  // UTM Builder computed link + real detector verification preview
  const cleanSlug = utmBloggerSlug.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  const cleanCamp = utmCampaign.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  const builtBloggerUrl = (() => {
    const base = payload.siteUrl.replace(/\/+$/, "");
    const qs = new URLSearchParams();
    if (cleanSlug) qs.set("utm_source", cleanSlug);
    qs.set("utm_medium", "blog");
    if (cleanCamp) qs.set("utm_campaign", cleanCamp);
    if (cleanSlug) qs.set("blogger", cleanSlug);
    return `${base}${utmPath}?${qs.toString()}`;
  })();

  const utmPreviewCheck = classifyTraffic({
    path: utmPath,
    utmSource: cleanSlug,
    utmMedium: "blog",
    utmCampaign: cleanCamp,
    bloggerParam: cleanSlug,
  });

  const copyBuiltUrl = async () => {
    try {
      await navigator.clipboard.writeText(builtBloggerUrl);
      setCopiedUrl(true);
      showToast("Blogger tracking link copied to clipboard", "ok");
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      showToast("Copy blocked by browser — copy manually from box", "err");
    }
  };

  // Board Exports (.xlsx, Printable PDF, CSV, JSON, WhatsApp, Email)
  const stamp = new Date().toISOString().slice(0, 10);

  const exportBoardXlsx = () => {
    const sheets: XlsxSheet[] = [
      {
        name: "Executive Summary",
        title: "Academic Support Platform — Founder Live Executive Briefing",
        subtitle: `Range: ${stats.windowLabel} | Scope: ${trafficScope === "public" ? "Public Visitors" : "All Routes"} | Generated: ${payload.generatedAt}`,
        headers: ["Metric", "Value", "Comparison / Notes"],
        rows: [
          ["Executive Health Score", `${stats.health.overallScore}/100`, "6-pillar live composite"],
          ["Humans Online Now (5m)", stats.live.humansOnline5m, `${stats.live.humansOnline15m} in last 15m`],
          ["Bloggers Online Now (5m)", stats.live.bloggersOnline5m, `${stats.live.bloggersOnline15m} in 15m · ${stats.live.rssReadersOnline5m} RSS readers`],
          ["Unique Visitors (Range)", stats.traffic.uniqueVisitors, stats.deltas.visitors.label],
          ["Pageviews (Range)", stats.traffic.totalPageviews, stats.deltas.pageviews.label],
          ["Unique Bloggers (Range)", stats.bloggers.uniqueBloggers, `${stats.bloggers.sharePct.toFixed(1)}% of traffic`],
          ["Blogger Sessions / Views", `${stats.bloggers.totalSessions} / ${stats.bloggers.pageviews}`, `Verified:${stats.bloggers.verifiedSessions} Likely:${stats.bloggers.likelySessions}`],
          ["Blogger vs General Conv %", `${stats.bloggers.conversionRate.toFixed(1)}%`, `vs ${stats.bloggers.generalConversionRate.toFixed(1)}% general`],
          ["Bot & AI Crawler Hits", stats.traffic.botEventsCount, "Separated from human totals"],
          ["Bounce Rate", `${stats.traffic.bounceRate.toFixed(1)}%`, `Avg engaged ${formatDuration(stats.traffic.avgSessionDuration)}`],
          ["GL Revenue", books.totalRevenue, cur],
          ["GL Expenses", books.totalExpenses, cur],
          ["GL Net Surplus / Deficit", books.netProfitPeriod, stats.finance.netMarginPct !== null ? `${stats.finance.netMarginPct.toFixed(1)}% margin` : "N/A"],
          ["GL Cash & Bank Balance", books.totalCashBalance, cur],
          ["Trial Balance Status", books.tbBalanced ? "BALANCED" : "CHECK", `${books.postedJournalsCount} posted journals`],
          ["Total Orders (All Time)", stats.operations.totalOrders, `${stats.operations.activeOrdersCount} active · ${stats.operations.sla.overdue} overdue`],
          ["Pending Payment Proofs", stats.finance.pendingPaymentSubmissionsCount, fmtMoney(stats.finance.pendingPaymentSum, cur)],
          ["Active Employees", stats.people.activeEmployeesCount, `${stats.people.linkedEmployeesCount} linked to platform auth`],
          ["Fixed Assets NBV", stats.assets.totalNbv, `${stats.assets.activeCount} active asset(s)`],
        ],
      },
      {
        name: "Time Series",
        title: `Live Time Series (${stats.windowLabel})`,
        headers: ["Period", "Pageviews", "Unique Visitors", "Unique Bloggers", "Blogger Views", "CTA Clicks", "Orders", "Enquiries", `Receipts (${cur})`, `Expenses (${cur})`],
        numericColumns: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        rows: stats.buckets.map((p) => [
          p.label,
          p.pageviews,
          p.uniqueVisitors,
          p.uniqueBloggers,
          p.bloggerViews,
          p.conversions,
          p.orders,
          p.enquiries,
          p.receiptsAmount,
          p.expensesAmount,
        ]),
      },
      {
        name: "Blogger Platforms",
        title: "Detected Blogger & Editorial Platforms",
        headers: ["Platform", "Sessions", "Unique Bloggers", "Pageviews", "Conversions", "Avg Engaged (s)", "Confidence"],
        numericColumns: [1, 2, 3, 4, 5],
        rows: stats.bloggers.platforms.map((b) => [
          b.platform,
          b.sessions,
          b.uniqueBloggers,
          b.pageviews,
          b.conversions,
          b.avgDuration,
          b.confidence,
        ]),
      },
      {
        name: "Traffic Channels",
        title: "Acquisition Channels Breakdown",
        headers: ["Channel", "Sessions", "Pageviews", "Conversions", "Share %"],
        numericColumns: [1, 2, 3, 4],
        rows: stats.traffic.channelBreakdown.map((c) => [c.label, c.sessions, c.pageviews, c.conversions, c.sharePct]),
      },
      {
        name: "Top Pages",
        title: "Top Visited Routes",
        headers: ["Path", "Section", "Views", "Unique Visitors", "Blogger Views", "Conversions", "Avg Time (s)", "Avg Scroll %"],
        numericColumns: [2, 3, 4, 5, 6, 7],
        rows: stats.traffic.topPages.map((p) => [
          p.path,
          p.section,
          p.views,
          p.uniqueVisitors,
          p.bloggerViews,
          p.conversions,
          p.avgDuration,
          p.avgScroll,
        ]),
      },
      {
        name: "IFRS Financial Position",
        title: "IAS 1 Balance Sheet & Liquidity Snapshot",
        headers: ["Line Item", `Amount (${cur})`, "Notes"],
        numericColumns: [1],
        rows: [
          ["Current Assets", books.totalCurrentAssets, "IAS 1"],
          ["Non-Current Assets", books.totalNonCurrentAssets, "IAS 1 / IAS 16"],
          ["Total Assets", books.totalAssets, ""],
          ["Current Liabilities", books.totalCurrentLiabilities, "IAS 1"],
          ["Non-Current Liabilities", books.totalNonCurrentLiabilities, "IAS 1"],
          ["Total Liabilities", books.totalLiabilities, ""],
          ["Total Equity (incl. Earnings)", books.totalEquityWithEarnings, ""],
          ["Working Capital", books.workingCapital, "CA - CL"],
          ["Operating Cash Flow (IAS 7)", books.operatingCash, "Period"],
          ["Investing Cash Flow (IAS 7)", books.investingCash, "Period"],
          ["Financing Cash Flow (IAS 7)", books.financingCash, "Period"],
        ],
      },
      {
        name: "Tracked Bloggers",
        title: "Verified Partner Blogger Registry",
        headers: ["Domain", "Name", "Category", "Handle", "UTM Tag", "Live Now", "Sessions", "Pageviews", "Conversions"],
        numericColumns: [5, 6, 7, 8],
        rows: stats.bloggers.trackedDomains.map((b) => [
          b.domain,
          b.blogger_name,
          b.category,
          b.contact_handle || "",
          b.utm_tag || "",
          b.liveNow,
          b.sessions,
          b.pageviews,
          b.conversions,
        ]),
      },
      {
        name: "App Corners",
        title: `All ${stats.appCorners.length} Connected Platform Corners`,
        headers: ["Group", "Corner", "Route", "Primary Metric", "Secondary Metric", "Status"],
        rows: stats.appCorners.map((c) => [c.group, c.title, c.href, c.primaryMetric, c.secondaryMetric, c.status]),
      },
    ];
    downloadXlsx(`ASP-Founder-Intelligence-${rangeTag}-${stamp}`, sheets);
    setExportOpen(false);
    showToast("Downloaded 8-sheet Excel workbook (.xlsx)", "ok");
  };

  const exportBoardPdf = () => {
    openPrintableDocument(
      {
        filename: `ASP-Founder-Board-Report-${rangeTag}-${stamp}`,
        badge: "FOUNDER INTELLIGENCE BRIEFING",
        title: "Executive Live Analytics & Decision Report",
        subtitle: `Academic Support Platform · Window: ${stats.windowLabel} · Scope: ${trafficScope === "public" ? "Public Visitors" : "All Routes"}`,
        documentNo: `ASP-EXEC-${stamp.replace(/-/g, "")}`,
        status: `HEALTH ${stats.health.overallScore}/100`,
        issuedAt: payload.generatedAt,
        highlightAmount: {
          label: `GL Cash & Bank Balance (${cur})`,
          value: fmtMoney(books.totalCashBalance, cur),
          note: `Net Surplus: ${fmtMoney(books.netProfitPeriod, cur)} · Live Now: ${stats.live.humansOnline5m} (${stats.live.bloggersOnline5m} bloggers)`,
        },
        meta: [
          { label: "Prepared For", value: `${payload.founderName} (${payload.founderRole})` },
          { label: "Analysis Window", value: stats.windowLabel },
          { label: "Unique Bloggers", value: `${stats.bloggers.uniqueBloggers} (${stats.bloggers.sharePct.toFixed(1)}% share)` },
          { label: "Trial Balance", value: books.tbBalanced ? "BALANCED" : "REQUIRES CHECK" },
        ],
        tables: [
          {
            caption: "1. Six-Pillar Executive Health Scorecard",
            headers: ["Pillar", "Score", "Status", "Live Evidence"],
            rows: stats.health.pillars.map((p) => [p.label, `${p.score}/${p.max}`, p.status.toUpperCase(), p.basis]),
          },
          {
            caption: "2. Priority Founder Decisions Queue",
            headers: ["Priority", "Domain", "Decision Title", "Metric", "Route"],
            rows: stats.decisions.map((d) => [d.priority.toUpperCase(), d.domain, d.title, d.metricBadge, d.href]),
          },
          {
            caption: "3. Real-Time Audience & Blogger Channels",
            headers: ["Channel", "Sessions", "Pageviews", "Share %"],
            numericColumns: [1, 2, 3],
            rows: stats.traffic.channelBreakdown.map((c) => [c.label, c.sessions, c.pageviews, `${c.sharePct.toFixed(1)}%`]),
          },
          {
            caption: "4. IFRS Financial Position Summary",
            headers: ["Line Item", `Amount (${cur})`],
            numericColumns: [1],
            rows: [
              ["GL Revenue", fmtMoney(books.totalRevenue, cur)],
              ["GL Expenses", fmtMoney(books.totalExpenses, cur)],
              ["GL Net Surplus / Deficit", fmtMoney(books.netProfitPeriod, cur)],
              ["Total Assets", fmtMoney(books.totalAssets, cur)],
              ["Total Liabilities", fmtMoney(books.totalLiabilities, cur)],
              ["Total Equity (incl. Earnings)", fmtMoney(books.totalEquityWithEarnings, cur)],
              ["Fixed Assets Net Book Value", fmtMoney(stats.assets.totalNbv, cur)],
            ],
          },
        ],
        notes: [
          "All metrics are computed strictly from live Supabase PostgreSQL records with zero synthetic or fabricated figures.",
          "Blogger detection classifies verifiable signals only (partner blogger registry, 60+ blog/editorial/RSS platforms, explicit UTM/?blogger= tags, and blog domain/path heuristics). Unattributed direct visits remain honestly labelled as Direct.",
        ],
        signatures: [
          { label: "Founder / Managing Director", value: payload.founderName },
          { label: "Generated Timestamp (UTC)", value: payload.generatedAt },
        ],
      },
      true,
    );
    setExportOpen(false);
  };

  const exportTrafficCsv = () => {
    downloadCsv(
      `ASP-Live-Visit-Telemetry-${stamp}`,
      [
        "timestamp",
        "event_type",
        "path",
        "section",
        "channel",
        "is_blogger",
        "blogger_platform",
        "blogger_confidence",
        "blogger_signal",
        "referrer_domain",
        "utm_source",
        "utm_medium",
        "utm_campaign",
        "country",
        "city",
        "device",
        "browser",
        "os",
        "engagement_sec",
        "scroll_pct",
        "is_bot",
        "user_role",
        "action_label",
      ],
      payload.visitEvents.map((e) => [
        e.created_at,
        e.event_type,
        e.path,
        e.section_group,
        e.traffic_channel,
        e.is_blogger ? "yes" : "no",
        e.blogger_platform || "",
        e.blogger_confidence || "",
        e.blogger_signal || "",
        e.referrer_domain || "",
        e.utm_source || "",
        e.utm_medium || "",
        e.utm_campaign || "",
        e.country_name || e.country_code || "",
        e.city || "",
        e.device_type || "",
        e.browser_family || "",
        e.os_family || "",
        e.engagement_seconds,
        e.scroll_depth,
        e.is_bot ? "yes" : "no",
        e.user_role || "anonymous",
        e.action_label || "",
      ]),
    );
    setExportOpen(false);
    showToast("Exported visit telemetry CSV", "ok");
  };

  const exportSnapshotJson = () => {
    downloadJson(`ASP-Founder-Snapshot-${stamp}`, {
      generatedAt: payload.generatedAt,
      windowLabel: stats.windowLabel,
      trafficScope,
      health: stats.health,
      live: {
        humansOnline5m: stats.live.humansOnline5m,
        bloggersOnline5m: stats.live.bloggersOnline5m,
        rssReadersOnline5m: stats.live.rssReadersOnline5m,
        staffInWorkspace5m: stats.live.staffInWorkspace5m,
        botsOnline5m: stats.live.botsOnline5m,
      },
      traffic: stats.traffic,
      bloggers: stats.bloggers,
      operations: stats.operations,
      people: stats.people,
      assets: stats.assets,
      contentAndGov: stats.contentAndGov,
      forecasts: stats.forecasts,
      anomalies: stats.anomalies,
      concentration: stats.concentration,
      decisions: stats.decisions,
    });
    setExportOpen(false);
    showToast("Exported full analytics JSON snapshot", "ok");
  };

  const briefSummaryText = [
    `ASP Founder Live Briefing (${stats.windowLabel})`,
    `Health Score: ${stats.health.overallScore}/100`,
    `Online Now (5m): ${stats.live.humansOnline5m} visitors (${stats.live.bloggersOnline5m} bloggers, ${stats.live.rssReadersOnline5m} RSS readers)`,
    `Traffic (${stats.windowLabel}): ${stats.traffic.uniqueVisitors} unique visitors · ${stats.traffic.totalPageviews} views · ${stats.bloggers.uniqueBloggers} bloggers (${stats.bloggers.sharePct.toFixed(1)}%)`,
    `GL Cash: ${fmtMoney(books.totalCashBalance, cur)} · Net Surplus: ${fmtMoney(books.netProfitPeriod, cur)} · TB: ${books.tbBalanced ? "Balanced" : "Check"}`,
    `Orders: ${stats.operations.activeOrdersCount} active (${stats.operations.sla.overdue} overdue) · Pending Payment Proofs: ${stats.finance.pendingPaymentSubmissionsCount}`,
    `Top Priority: ${stats.decisions[0]?.title || "All systems healthy"}`,
  ].join("\n");

  // Filtered live presence sessions
  const visibleSessions = (() => {
    const winMs = sessionWindow === "5m" ? 5 * 60_000 : sessionWindow === "30m" ? 30 * 60_000 : 24 * 3_600_000;
    const cutoff = effectiveNowMs - winMs;
    return payload.activeSessions.filter((s) => {
      const t = new Date(s.last_seen_at).getTime();
      if (!Number.isFinite(t) || t < cutoff) return false;
      if (sessionFilter === "bloggers") return s.is_blogger && !s.is_bot;
      if (sessionFilter === "bots") return s.is_bot;
      if (sessionFilter === "public") {
        return !s.is_bot && !["admin", "finance", "manage", "tutor", "reviewer"].includes(s.section_group);
      }
      if (sessionFilter === "staff") return s.is_authenticated && Boolean(s.user_role && s.user_role !== "student");
      return includeBots ? true : !s.is_bot;
    });
  })();

  const trackedSet = new Set(payload.trackedBloggers.map((b) => b.domain.toLowerCase()));

  // App Corner Map filtering
  const cornerGroups = [
    "All",
    "Public Website",
    "Founder & Governance",
    "Operations & Academic",
    "Finance & Accounting",
    "People, HR & Assets",
    "Workspaces & Tools",
  ];
  const filteredCorners = stats.appCorners.filter((c) => {
    if (cornerGroup !== "All" && c.group !== cornerGroup) return false;
    if (cornerQuery.trim()) {
      const q = cornerQuery.trim().toLowerCase();
      return (
        c.title.toLowerCase().includes(q) ||
        c.href.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        c.roles.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Event Stream filtering
  const filteredStream = stats.unifiedEvents.filter((ev) => {
    if (streamKind !== "all" && ev.category !== streamKind) return false;
    if (streamQuery.trim()) {
      const q = streamQuery.trim().toLowerCase();
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.subtitle.toLowerCase().includes(q) ||
        ev.badge.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // 20-Role full map with live permission & account counts
  const roleCountLookup = new Map(stats.people.roleDistribution.map((r) => [r.key, r.count]));
  const rolePermLookup = new Map<string, number>();
  for (const rp of payload.workspaceRolePermissions) {
    if (rp.enabled) {
      const key = String(rp.role || "");
      rolePermLookup.set(key, (rolePermLookup.get(key) || 0) + 1);
    }
  }

  // What-If Scenario Simulator (explicitly tagged non-ledger model)
  const simMonthlyVisits = simBloggers * simVisitsPerBlogger;
  const simNewOrders = Math.round(simMonthlyVisits * (simConvPct / 100));
  const simGrossRev = simNewOrders * simAvgOrder;
  const simBloggerCost = simBloggers * simCostPerBlogger;
  const simNetContrib = simGrossRev - simBloggerCost;
  const simRoiPct = simBloggerCost > 0 ? ((simGrossRev - simBloggerCost) / simBloggerCost) * 100 : null;
  const simFixedBurn = stats.people.totalBasePayrollMonthly + stats.finance.monthlyBurnRate;
  const simNetPerBlogger = simVisitsPerBlogger * (simConvPct / 100) * simAvgOrder - simCostPerBlogger;
  const simBreakEvenBloggers =
    simFixedBurn > 0 && simNetPerBlogger > 0 ? Math.ceil(simFixedBurn / simNetPerBlogger) : null;

  const healthColor =
    stats.health.overallScore >= 75 ? "#8dd5c3" : stats.health.overallScore >= 45 ? "#d5bb83" : "#f1a6a6";

  const cornerBadge = (s: AppCornerTile["status"]) => {
    if (s === "action") return { bg: "rgba(241,166,166,0.16)", fg: "#f1a6a6", label: "Action" };
    if (s === "live") return { bg: "rgba(141,213,195,0.18)", fg: "#8dd5c3", label: "Live" };
    if (s === "healthy") return { bg: "rgba(126,168,248,0.16)", fg: "#9dc0ff", label: "Healthy" };
    return { bg: "rgba(213,187,131,0.16)", fg: "#e9d096", label: "Setup" };
  };

  const streamBadge = (cat: UnifiedEvent["category"]) => {
    switch (cat) {
      case "blogger":
        return { bg: "rgba(213,187,131,0.2)", fg: "#f3dca6", label: "BLOGGER" };
      case "visit":
        return { bg: "rgba(126,168,248,0.16)", fg: "#9dc0ff", label: "VISIT" };
      case "conversion":
        return { bg: "rgba(244,185,127,0.18)", fg: "#f7cb9c", label: "CTA" };
      case "order":
        return { bg: "rgba(192,156,245,0.18)", fg: "#d6bfff", label: "ORDER" };
      case "enquiry":
        return { bg: "rgba(87,209,232,0.16)", fg: "#7de0f2", label: "ENQUIRY" };
      case "finance":
        return { bg: "rgba(141,213,195,0.18)", fg: "#8dd5c3", label: "FINANCE" };
      case "payroll":
        return { bg: "rgba(104,225,182,0.16)", fg: "#80e8c2", label: "PAYROLL" };
      case "alert":
        return { bg: "rgba(241,166,166,0.18)", fg: "#f1a6a6", label: "ALERT" };
      default:
        return { bg: "rgba(255,255,255,0.08)", fg: "#cbd5e1", label: "AUDIT" };
    }
  };

  return (
    <div className="space-y-5 pb-12 text-slate-100">
      {/* Live toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-2xl"
          style={{
            background: toast.tone === "ok" ? "rgba(16, 36, 33, 0.96)" : "rgba(44, 18, 22, 0.96)",
            borderColor: toast.tone === "ok" ? "rgba(141,213,195,0.45)" : "rgba(241,166,166,0.45)",
            color: toast.tone === "ok" ? "#c2f2e5" : "#ffd0d0",
          }}
        >
          {toast.tone === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Hero Header */}
      <section
        className="relative overflow-hidden rounded-2xl border p-5 sm:p-6"
        style={{
          background:
            "radial-gradient(120% 100% at 0% 0%, rgba(141,213,195,0.11) 0%, rgba(20,28,39,0.96) 48%, rgba(12,17,25,0.98) 100%)",
          borderColor: "rgba(255,255,255,0.09)",
        }}
      >
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#8dd5c3]/30 bg-[#8dd5c3]/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8dd5c3]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    realtimeStatus === "live"
                      ? "animate-pulse bg-[#8dd5c3]"
                      : realtimeStatus === "paused"
                        ? "bg-slate-400"
                        : "animate-pulse bg-[#d5bb83]"
                  }`}
                />
                {realtimeStatus === "live"
                  ? "Realtime Connected · 22 Tables"
                  : realtimeStatus === "paused"
                    ? "Live Stream Paused"
                    : realtimeStatus === "polling"
                      ? "Live Polling Active (25s)"
                      : "Connecting Realtime…"}
              </span>
              <span className="text-[11px] tabular-nums text-slate-400">
                Synced {fmtAgo(payload.generatedAt, effectiveNowMs)}
                {livePulseCount > 0 && ` · ${livePulseCount} live event${livePulseCount === 1 ? "" : "s"}`}
                {lastTriggerTable && ` (${lastTriggerTable.replace(/_/g, " ")})`}
              </span>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">
              Founder Live Intelligence Command Center
            </h1>
            <p className="max-w-3xl text-xs leading-relaxed text-slate-300 sm:text-sm">
              Welcome, <strong className="text-white">{payload.founderName}</strong>. Real-time executive analytics
              linked to every corner of Academic Support Platform — automatic live visitor &amp; blogger detection,
              IFRS books &amp; cash runway, commercial funnel, SLA risk, payroll, assets, and statistical forecasting.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setTab("traffic")}
              className="flex items-center gap-3 rounded-xl border border-[#8dd5c3]/25 bg-[#0c1119]/75 px-3.5 py-2.5 text-left transition-colors hover:border-[#8dd5c3]/50"
            >
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#8dd5c3] opacity-60" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-[#8dd5c3]" />
              </span>
              <div>
                <div className="text-lg font-bold leading-none tabular-nums text-white">
                  {stats.live.humansOnline5m}
                </div>
                <div className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-400">Online Now</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("traffic");
                setSessionFilter("bloggers");
              }}
              className="flex items-center gap-3 rounded-xl border border-[#d5bb83]/30 bg-[#0c1119]/75 px-3.5 py-2.5 text-left transition-colors hover:border-[#d5bb83]/60"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#d5bb83]/15 text-[#d5bb83]">
                <BookOpen className="h-4 w-4" />
              </span>
              <div>
                <div className="text-lg font-bold leading-none tabular-nums text-[#f3dca6]">
                  {stats.live.bloggersOnline5m}
                </div>
                <div className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-400">Bloggers Live</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab("corners")}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-100 transition-colors hover:border-white/25 hover:bg-white/[0.08]"
            >
              <Grid className="h-4 w-4 text-[#7ea8f8]" />
              <span>All {stats.appCorners.length} Corners</span>
            </button>
          </div>
        </div>
      </section>

      {/* Sticky Interactive Controls Bar */}
      <div
        className="sticky top-0 z-20 rounded-2xl border px-3 py-2.5 shadow-lg"
        style={{
          background: "rgba(15, 22, 32, 0.92)",
          borderColor: "rgba(255,255,255,0.09)",
          backdropFilter: "blur(12px)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {RANGE_OPTIONS.map((opt) => {
              const active = range === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRange(opt.key)}
                  className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors"
                  style={{
                    background: active ? "#8dd5c3" : "rgba(255,255,255,0.04)",
                    color: active ? "#081217" : "#b2bfcf",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTrafficScope((s) => (s === "public" ? "all" : "public"))}
              title="Toggle between public external website traffic and all routes including internal staff workspaces"
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors"
              style={{
                borderColor: trafficScope === "public" ? "rgba(141,213,195,0.35)" : "rgba(255,255,255,0.12)",
                background: trafficScope === "public" ? "rgba(141,213,195,0.1)" : "rgba(255,255,255,0.03)",
                color: trafficScope === "public" ? "#c5f2e6" : "#cbd5e1",
              }}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>{trafficScope === "public" ? "Public Traffic" : "All Routes"}</span>
            </button>

            <button
              type="button"
              onClick={() => setIncludeBots((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors"
              style={{
                borderColor: includeBots ? "rgba(213,187,131,0.4)" : "rgba(255,255,255,0.12)",
                background: includeBots ? "rgba(213,187,131,0.12)" : "rgba(255,255,255,0.03)",
                color: includeBots ? "#f1d9a0" : "#cbd5e1",
              }}
            >
              <Bot className="h-3.5 w-3.5" />
              <span>{includeBots ? "+ Bots" : "Humans Only"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAutoLive((prev) => {
                  if (!prev) setChannelState("connecting");
                  return !prev;
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/[0.08]"
            >
              {autoLive ? (
                <Pause className="h-3.5 w-3.5 text-[#8dd5c3]" />
              ) : (
                <Play className="h-3.5 w-3.5 text-[#d5bb83]" />
              )}
              <span className="hidden sm:inline">{autoLive ? "Auto-Live" : "Paused"}</span>
            </button>

            <button
              type="button"
              onClick={() => void refreshData("manual")}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/[0.08] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-[#8dd5c3]" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setExportOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d5bb83]/40 bg-[#d5bb83]/15 px-3 py-1.5 text-[11px] font-semibold text-[#f3dca6] hover:bg-[#d5bb83]/25"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Pack</span>
              </button>
              {exportOpen && (
                <div
                  className="absolute right-0 top-10 z-40 w-60 rounded-xl border p-1.5 shadow-2xl"
                  style={{ background: "#111924", borderColor: "rgba(255,255,255,0.14)" }}
                >
                  <button
                    type="button"
                    onClick={exportBoardXlsx}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-100 hover:bg-white/[0.07]"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-[#8dd5c3]" />
                    <div>
                      <div className="font-semibold">Excel Workbook (.xlsx)</div>
                      <div className="text-[10px] text-slate-400">8 structured analytics sheets</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={exportBoardPdf}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-100 hover:bg-white/[0.07]"
                  >
                    <Printer className="h-4 w-4 text-[#d5bb83]" />
                    <div>
                      <div className="font-semibold">Board Report PDF / Print</div>
                      <div className="text-[10px] text-slate-400">Branded ASP executive layout</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={exportTrafficCsv}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-100 hover:bg-white/[0.07]"
                  >
                    <FileText className="h-4 w-4 text-[#7ea8f8]" />
                    <div>
                      <div className="font-semibold">Visit &amp; Blogger CSV</div>
                      <div className="text-[10px] text-slate-400">{payload.visitEvents.length} raw telemetry rows</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={exportSnapshotJson}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-100 hover:bg-white/[0.07]"
                  >
                    <Layers className="h-4 w-4 text-[#c09cf5]" />
                    <div>
                      <div className="font-semibold">Full JSON Snapshot</div>
                      <div className="text-[10px] text-slate-400">Machine-readable KPIs &amp; forecasts</div>
                    </div>
                  </button>
                  <div className="my-1 border-t border-white/[0.08]" />
                  <button
                    type="button"
                    onClick={() => {
                      shareViaWhatsApp(briefSummaryText);
                      setExportOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-100 hover:bg-white/[0.07]"
                  >
                    <MessageSquare className="h-4 w-4 text-[#68e1b6]" />
                    <span>Share Brief on WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      shareViaEmail(`ASP Founder Briefing — ${stamp}`, briefSummaryText);
                      setExportOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-100 hover:bg-white/[0.07]"
                  >
                    <Mail className="h-4 w-4 text-[#57d1e8]" />
                    <span>Share Brief via Email</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 9-Tab Navigation Rail */}
        <div
          className="mt-2.5 flex items-center gap-1 overflow-x-auto border-t border-white/[0.06] pb-1 pt-2 xl:flex-wrap xl:overflow-visible"
          style={{ scrollbarWidth: "thin", scrollbarColor: "#334252 transparent" }}
        >
          {TAB_ITEMS.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
                style={{
                  background: active ? "rgba(141,213,195,0.16)" : "transparent",
                  color: active ? "#8dd5c3" : "#9aa8bc",
                  border: active ? "1px solid rgba(141,213,195,0.35)" : "1px solid transparent",
                }}
              >
                <span className="hidden md:inline">
                  {item.key === "corners" ? `Every Corner (${stats.appCorners.length})` : item.label}
                </span>
                <span className="md:hidden">{item.shortLabel}</span>
                {item.key === "traffic" && stats.live.bloggersOnline5m > 0 && (
                  <span className="ml-1.5 rounded-full bg-[#d5bb83] px-1.5 text-[9px] font-bold tabular-nums text-[#0c1119]">
                    {stats.live.bloggersOnline5m}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Partial data warning (only shown if any table read failed) */}
      {payload.errors.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#d5bb83]/35 bg-[#d5bb83]/10 px-4 py-3 text-xs text-[#f3dca6]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Partial telemetry warning:</strong> Some tables could not be loaded and show 0:{" "}
            {payload.errors.join(", ")}.
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 1: EXECUTIVE OVERVIEW
         ===================================================================== */}
      {tab === "overview" && (
        <div className="space-y-5">
          {/* 6 Top Command KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <button
              type="button"
              onClick={() => setTab("traffic")}
              className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-4 text-left transition-colors hover:border-[#8dd5c3]/40"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>Live Right Now</span>
                <Radio className="h-3.5 w-3.5 text-[#8dd5c3]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums text-white">{stats.live.humansOnline5m}</span>
                <span className="text-[11px] text-[#8dd5c3]">5m window</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span>{stats.live.humansOnline15m} in 15m</span>
                <span className="font-medium text-[#d5bb83]">{stats.live.bloggersOnline5m} bloggers</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("traffic");
                setSessionFilter("bloggers");
              }}
              className="rounded-2xl border border-[#d5bb83]/25 bg-gradient-to-br from-[#1b2028] to-[#141c27] p-4 text-left transition-colors hover:border-[#d5bb83]/55"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-[#e6cf98]">
                <span>Bloggers ({rangeTag})</span>
                <BookOpen className="h-3.5 w-3.5 text-[#d5bb83]" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-3xl font-bold tabular-nums text-[#f5e1b0]">
                  {stats.bloggers.uniqueBloggers}
                </span>
                <DeltaBadge delta={stats.deltas.bloggers} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span>{stats.bloggers.pageviews} views</span>
                <span>{stats.bloggers.sharePct.toFixed(1)}% share</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab("traffic")}
              className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-4 text-left transition-colors hover:border-[#7ea8f8]/40"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>Visitors ({rangeTag})</span>
                <Globe className="h-3.5 w-3.5 text-[#7ea8f8]" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-3xl font-bold tabular-nums text-white">{stats.traffic.uniqueVisitors}</span>
                <DeltaBadge delta={stats.deltas.visitors} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span>{stats.traffic.totalPageviews} views</span>
                <span>Avg {formatDuration(stats.traffic.avgSessionDuration)}</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab("finance")}
              className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-4 text-left transition-colors hover:border-[#8dd5c3]/40"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>GL Cash &amp; Bank</span>
                <Wallet className="h-3.5 w-3.5 text-[#8dd5c3]" />
              </div>
              <div className="mt-2 truncate text-2xl font-bold tabular-nums text-white">
                {fmtCompactMoney(books.totalCashBalance, cur)}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span>Rev {fmtCompactMoney(books.totalRevenue, cur)}</span>
                <span className={books.tbBalanced ? "text-[#8dd5c3]" : "text-[#f1a6a6]"}>
                  {books.tbBalanced ? "TB OK" : "Check TB"}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab("operations")}
              className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-4 text-left transition-colors hover:border-[#c09cf5]/40"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>Active Orders</span>
                <Briefcase className="h-3.5 w-3.5 text-[#c09cf5]" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-3xl font-bold tabular-nums text-white">
                  {stats.operations.activeOrdersCount}
                </span>
                <DeltaBadge delta={stats.deltas.orders} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">{stats.operations.totalOrders} total</span>
                <span
                  className={
                    stats.operations.sla.overdue > 0 ? "font-semibold text-[#f1a6a6]" : "text-[#8dd5c3]"
                  }
                >
                  {stats.operations.sla.overdue > 0 ? `${stats.operations.sla.overdue} overdue` : "SLA clean"}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab("governance")}
              className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-4 text-left transition-colors hover:border-white/25"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>Health Index</span>
                <Sparkles className="h-3.5 w-3.5" style={{ color: healthColor }} />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-3xl font-bold tabular-nums" style={{ color: healthColor }}>
                  {stats.health.overallScore}
                </span>
                <span className="text-xs text-slate-400">/ 100</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${stats.health.overallScore}%`, background: healthColor }}
                />
              </div>
            </button>
          </div>

          {/* Primary Trend Chart + Six-Pillar Health Radar */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Multi-Dimensional Performance Trajectory ({stats.windowLabel})
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Click any metric pill to compare visitors, bloggers, pageviews, CTAs, orders, enquiries, receipts, or expenses.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMovingAvg((v) => !v)}
                  className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-white/[0.07]"
                >
                  {showMovingAvg ? "✓ 3-pt Trendline" : "+ 3-pt Trendline"}
                </button>
              </div>
              <MultiSeriesTrendChart
                data={stats.buckets}
                series={TREND_SERIES}
                activeKeys={activeTrendKeys}
                onToggleKey={toggleTrendKey}
                currency={cur}
                showMovingAvg={showMovingAvg}
                height={265}
              />
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-4">
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">6-Pillar Executive Health</h2>
                  <p className="text-[11px] text-slate-400">Live composite ({stats.health.overallScore}/100)</p>
                </div>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
                  style={{ background: `${healthColor}22`, color: healthColor }}
                >
                  {stats.health.overallScore >= 75 ? "STRONG" : stats.health.overallScore >= 45 ? "WATCH" : "ACTION"}
                </span>
              </div>
              <HealthRadarSvg pillars={stats.health.pillars} />
            </div>
          </div>

          {/* Priority Decision Queue + Funnel */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">Priority Founder Decision Queue</h2>
                  <p className="text-[11px] text-slate-400">
                    Auto-ranked action alerts derived strictly from live database conditions.
                  </p>
                </div>
                <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] tabular-nums text-slate-300">
                  {stats.decisions.length} items
                </span>
              </div>
              <div className="space-y-2.5">
                {stats.decisions.slice(0, 7).map((d) => {
                  const tone =
                    d.priority === "critical"
                      ? { border: "rgba(241,166,166,0.4)", bg: "rgba(241,166,166,0.08)", badge: "#f1a6a6" }
                      : d.priority === "high"
                        ? { border: "rgba(213,187,131,0.35)", bg: "rgba(213,187,131,0.07)", badge: "#d5bb83" }
                        : d.priority === "medium"
                          ? { border: "rgba(126,168,248,0.3)", bg: "rgba(126,168,248,0.06)", badge: "#7ea8f8" }
                          : { border: "rgba(141,213,195,0.3)", bg: "rgba(141,213,195,0.06)", badge: "#8dd5c3" };
                  return (
                    <div
                      key={d.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                      style={{ borderColor: tone.border, background: tone.bg }}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                            style={{ background: `${tone.badge}28`, color: tone.badge }}
                          >
                            {d.priority}
                          </span>
                          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                            {d.domain}
                          </span>
                          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] tabular-nums text-slate-200">
                            {d.metricBadge}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-white sm:text-[13px]">{d.title}</div>
                        <div className="text-[11px] leading-relaxed text-slate-300">{d.detail}</div>
                      </div>
                      <Link
                        href={d.href}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#0c1119]/75 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:border-white/35 hover:bg-[#0c1119]"
                      >
                        <span>{d.ctaLabel}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-5">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-white">End-to-End Conversion Funnel</h2>
                <p className="text-[11px] text-slate-400">
                  Click any stage to jump straight to that operational module.
                </p>
              </div>
              <FunnelChart steps={stats.funnelSteps} />
            </div>
          </div>

          {/* 3 Cross-Domain Snapshots */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Acquisition Channels ({rangeTag})
                </h3>
                <button
                  type="button"
                  onClick={() => setTab("traffic")}
                  className="text-[11px] font-medium text-[#8dd5c3] hover:underline"
                >
                  Open lab →
                </button>
              </div>
              <DonutChartSvg
                slices={stats.traffic.channelBreakdown.map((c) => ({
                  key: c.key,
                  label: c.label,
                  value: c.sessions,
                  color: c.color,
                }))}
                centerLabel="Sessions"
                centerValue={String(stats.traffic.totalSessions)}
                emptyLabel="Tracking live"
              />
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Order Pipeline (All Time)
                </h3>
                <Link href="/admin/orders" className="text-[11px] font-medium text-[#8dd5c3] hover:underline">
                  Manage →
                </Link>
              </div>
              <DonutChartSvg
                slices={stats.operations.orderStatusMix.map((s) => ({
                  key: s.label,
                  label: s.label.replace(/_/g, " "),
                  value: s.count,
                  color: ORDER_STATUS_COLORS[s.label] || "#8dd5c3",
                }))}
                centerLabel="Orders"
                centerValue={String(stats.operations.totalOrders)}
                emptyLabel="No orders yet"
              />
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Fast Jump — Key Corners
                </h3>
                <button
                  type="button"
                  onClick={() => setTab("corners")}
                  className="text-[11px] font-medium text-[#8dd5c3] hover:underline"
                >
                  All {stats.appCorners.length} →
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: "General Ledger", href: "/finance/ledger", val: `${books.postedJournalsCount} posted` },
                  { label: "Payment Proofs", href: "/finance/receipts", val: `${stats.finance.pendingPaymentSubmissionsCount} pending` },
                  { label: "Orders Board", href: "/admin/orders", val: `${stats.operations.activeOrdersCount} active` },
                  { label: "Appointments", href: "/admin/appointments", val: `${stats.operations.upcomingAppointmentsCount} upcoming` },
                  { label: "Enquiries", href: "/admin/enquiries", val: `${stats.operations.openEnquiriesCount} open` },
                  { label: "Monthly Payroll", href: "/finance/payroll", val: `${stats.people.activeEmployeesCount} staff` },
                  { label: "Fixed Assets", href: "/finance/assets", val: `${stats.assets.activeCount} assets` },
                  { label: "20-Role Access", href: "/admin/manage/access", val: `${stats.people.enabledPermissions} rules` },
                ].map((q) => (
                  <Link
                    key={q.href}
                    href={q.href}
                    className="flex flex-col justify-between rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2 transition-colors hover:border-[#8dd5c3]/40 hover:bg-white/[0.05]"
                  >
                    <span className="truncate text-xs font-medium text-slate-100">{q.label}</span>
                    <span className="mt-0.5 text-[10px] tabular-nums text-slate-400">{q.val}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: LIVE TRAFFIC & BLOGGERS
         ===================================================================== */}
      {tab === "traffic" && (
        <div className="space-y-5">
          {/* Blogger Real-Time Spotlight Banner */}
          <div
            className="rounded-2xl border p-5"
            style={{
              background:
                "linear-gradient(135deg, rgba(213,187,131,0.12) 0%, rgba(20,28,39,0.96) 55%, rgba(192,156,245,0.08) 100%)",
              borderColor: "rgba(213,187,131,0.28)",
            }}
          >
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#f0d699]">
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Real-Time Visitor &amp; Blogger Attribution Engine</span>
                </div>
                <h2 className="text-lg font-semibold text-white">
                  Automatic Detection of Bloggers, Editorial Readers &amp; RSS Feeds
                </h2>
                <p className="max-w-3xl text-xs leading-relaxed text-slate-300">
                  Every visit is automatically classified from verifiable signals: your{" "}
                  <strong>Tracked Blogger Registry</strong>, <strong>60+ blog/editorial/RSS platforms</strong>{" "}
                  (Medium, Substack, WordPress, Blogger, Ghost, Dev.to, Hashnode, Beehiiv, Feedly, Inoreader, Flipboard,
                  Wix/Squarespace blogs), <strong>explicit UTM / <code>?blogger=</code> tags</strong>, and{" "}
                  <strong>blog domain/path heuristics</strong>. Unattributed direct visits remain honestly labelled as{" "}
                  <em>Direct</em> — zero invented blogger guesses.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <div className="rounded-xl border border-[#d5bb83]/30 bg-[#0c1119]/75 px-3 py-2 text-center">
                  <div className="text-xl font-bold tabular-nums text-[#f3dca6]">{stats.bloggers.verifiedSessions}</div>
                  <div className="text-[10px] text-slate-400">Verified (High)</div>
                </div>
                <div className="rounded-xl border border-[#c09cf5]/30 bg-[#0c1119]/75 px-3 py-2 text-center">
                  <div className="text-xl font-bold tabular-nums text-[#d8c2ff]">{stats.bloggers.likelySessions}</div>
                  <div className="text-[10px] text-slate-400">Likely (Med)</div>
                </div>
                <div className="rounded-xl border border-[#57d1e8]/30 bg-[#0c1119]/75 px-3 py-2 text-center">
                  <div className="flex items-center justify-center gap-1 text-xl font-bold tabular-nums text-[#8de8f7]">
                    <Rss className="h-3.5 w-3.5" />
                    {stats.bloggers.rssReaderHits}
                  </div>
                  <div className="text-[10px] text-slate-400">RSS / Feed Hits</div>
                </div>
              </div>
            </div>
          </div>

          {/* 8 Audience & Blogger KPI Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: "Humans Online Now (5m)",
                value: String(stats.live.humansOnline5m),
                sub: `${stats.live.humansOnline15m} in 15m · ${stats.live.staffInWorkspace5m} staff in workspace`,
                accent: "#8dd5c3",
              },
              {
                label: "Bloggers Online Now (5m)",
                value: String(stats.live.bloggersOnline5m),
                sub: `${stats.live.bloggersOnline15m} in 15m · ${stats.live.rssReadersOnline5m} RSS readers`,
                accent: "#d5bb83",
              },
              {
                label: `Unique Bloggers (${rangeTag})`,
                value: String(stats.bloggers.uniqueBloggers),
                sub: `${stats.bloggers.totalSessions} sessions · ${stats.bloggers.pageviews} views (${stats.bloggers.sharePct.toFixed(1)}%)`,
                delta: stats.deltas.bloggers,
                accent: "#f0d699",
              },
              {
                label: "Blogger vs General CTA Rate",
                value: `${stats.bloggers.conversionRate.toFixed(1)}%`,
                sub: `vs ${stats.bloggers.generalConversionRate.toFixed(1)}% general · Avg ${formatDuration(stats.bloggers.avgDuration)}`,
                accent: "#c09cf5",
              },
              {
                label: `Unique Visitors (${rangeTag})`,
                value: String(stats.traffic.uniqueVisitors),
                sub: `${stats.traffic.newVisitors} new · ${stats.traffic.returningVisitors} returning`,
                delta: stats.deltas.visitors,
                accent: "#7ea8f8",
              },
              {
                label: `Total Pageviews (${rangeTag})`,
                value: String(stats.traffic.totalPageviews),
                sub: `${stats.traffic.pagesPerSession.toFixed(2)} pages / session · ${stats.traffic.resourcesReaders} blog readers`,
                delta: stats.deltas.pageviews,
                accent: "#57d1e8",
              },
              {
                label: "Avg Engaged Time / Scroll",
                value: formatDuration(stats.traffic.avgSessionDuration),
                sub: `Avg scroll ${stats.traffic.avgScrollDepth}% · Bounce ${stats.traffic.bounceRate.toFixed(1)}%`,
                accent: "#68e1b6",
              },
              {
                label: "Bots & AI Crawlers",
                value: String(stats.traffic.botEventsCount),
                sub: `${stats.live.botsOnline5m} online now · ${includeBots ? "included" : "excluded"}`,
                accent: "#9ca3af",
              },
            ].map((k) => (
              <div key={k.label} className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-4">
                <div className="text-[11px] font-medium text-slate-400">{k.label}</div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold tabular-nums" style={{ color: k.accent }}>
                    {k.value}
                  </span>
                  {k.delta && <DeltaBadge delta={k.delta} />}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Live Presence Sessions Table */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#8dd5c3]" />
                  Live Active Visitor &amp; Blogger Sessions
                </h3>
                <p className="text-[11px] text-slate-400">
                  Real-time presence updated via 25-second heartbeats &amp; Supabase Realtime. Zero raw IP storage.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(["5m", "30m", "24h"] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setSessionWindow(w)}
                    className="rounded-lg px-2 py-1 text-[10px] font-semibold uppercase"
                    style={{
                      background: sessionWindow === w ? "rgba(126,168,248,0.22)" : "rgba(255,255,255,0.04)",
                      color: sessionWindow === w ? "#b4ceff" : "#94a3b8",
                    }}
                  >
                    {w}
                  </button>
                ))}
                <span className="mx-1 h-4 w-px bg-white/10" />
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "bloggers", label: "Bloggers Only" },
                    { id: "public", label: "Public" },
                    { id: "staff", label: "Staff" },
                    { id: "bots", label: "Bots" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSessionFilter(f.id)}
                    className="rounded-lg px-2.5 py-1 text-[10px] font-semibold"
                    style={{
                      background: sessionFilter === f.id ? "rgba(213,187,131,0.22)" : "rgba(255,255,255,0.04)",
                      color: sessionFilter === f.id ? "#f3dca6" : "#94a3b8",
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="py-2 pr-3">Status / Type</th>
                    <th className="py-2 pr-3">Current Page</th>
                    <th className="py-2 pr-3">Source / Blogger Signal</th>
                    <th className="py-2 pr-3">Location</th>
                    <th className="py-2 pr-3">Device / Browser</th>
                    <th className="py-2 pr-3 text-right">Pages</th>
                    <th className="py-2 pr-3 text-right">Engaged</th>
                    <th className="py-2 text-right">Last Seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {visibleSessions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-xs text-slate-400">
                        No sessions match this filter in the last {sessionWindow}. Open any public page or use the{" "}
                        <strong>Test Live Visit</strong> button in the Blogger Link Builder below to watch it appear here live.
                      </td>
                    </tr>
                  ) : (
                    visibleSessions.slice(0, 40).map((s) => {
                      const onlineNow = effectiveNowMs - new Date(s.last_seen_at).getTime() <= 5 * 60_000;
                      const chMeta =
                        CHANNEL_META[(s.traffic_channel as TrafficChannel) || "direct"] || CHANNEL_META.direct;
                      return (
                        <tr key={s.session_id} className="hover:bg-white/[0.025]">
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2">
                              <span className={`h-2 w-2 rounded-full ${onlineNow ? "bg-[#8dd5c3]" : "bg-slate-600"}`} />
                              {s.is_bot ? (
                                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                                  BOT
                                </span>
                              ) : s.is_blogger ? (
                                <span className="rounded bg-[#d5bb83]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#f3dca6]">
                                  BLOGGER
                                </span>
                              ) : s.user_role ? (
                                <span className="rounded bg-[#7ea8f8]/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#b5ceff]">
                                  {s.user_role.replace(/_/g, " ")}
                                </span>
                              ) : (
                                <span className="rounded bg-[#8dd5c3]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#9ce2d0]">
                                  VISITOR
                                </span>
                              )}
                              {s.is_returning && (
                                <span className="text-[9px] text-slate-400" title="Returning visitor">
                                  ↩
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <Link
                              href={s.current_path}
                              className="font-mono text-[11px] text-white hover:text-[#8dd5c3] hover:underline"
                            >
                              {s.current_path}
                            </Link>
                            <div className="text-[10px] text-slate-500">Landing: {s.landing_path}</div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full" style={{ background: chMeta.color }} />
                              <span className="font-medium text-slate-200">
                                {s.blogger_platform || s.referrer_domain || s.utm_source || chMeta.label}
                              </span>
                            </div>
                            {s.blogger_signal && (
                              <div className="mt-0.5 flex items-center gap-1.5">
                                <ConfidenceBadge level={s.blogger_confidence} />
                                <span className="max-w-[200px] truncate text-[10px] text-slate-400">
                                  {s.blogger_signal}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-300">
                            {s.city
                              ? `${s.city}, ${s.country_code || s.country_name || ""}`
                              : s.country_name || s.country_code || "—"}
                          </td>
                          <td className="py-2.5 pr-3 text-[11px] text-slate-300">
                            <span className="capitalize">{s.device_type || "—"}</span>
                            <span className="text-slate-500"> · </span>
                            <span>{s.browser_family || "—"}</span>
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums text-white">{s.pageviews_count}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums text-slate-300">
                            {formatDuration(s.engagement_seconds)}
                          </td>
                          <td className="py-2.5 text-right text-[11px] tabular-nums text-slate-400">
                            {fmtAgo(s.last_seen_at, effectiveNowMs)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Channel Mix + Blogger Platforms */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Traffic Acquisition Mix</h3>
                <span className="text-[10px] text-slate-400 tabular-nums">
                  HHI: {stats.concentration.traffic.hhi} ({stats.concentration.traffic.level})
                </span>
              </div>
              <DonutChartSvg
                slices={stats.traffic.channelBreakdown.map((c) => ({
                  key: c.key,
                  label: c.label,
                  value: c.sessions,
                  color: c.color,
                }))}
                centerLabel="Sessions"
                centerValue={String(stats.traffic.totalSessions)}
                emptyLabel="No sessions yet"
              />
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Detected Blogger &amp; Editorial Platforms</h3>
                <span className="text-[11px] text-slate-400">
                  {stats.bloggers.platforms.length} active · HHI {stats.concentration.bloggers.hhi} (
                  {stats.concentration.bloggers.level})
                </span>
              </div>
              <HorizontalBarList
                items={stats.bloggers.platforms.map((b) => ({
                  key: b.platform,
                  label: b.platform,
                  sublabel: `${b.uniqueBloggers} unique · ${b.pageviews} views · ${b.conversions} CTA · ${b.confidence}`,
                  value: b.sessions,
                  color: b.confidence === "verified" ? "#d5bb83" : b.confidence === "likely" ? "#c09cf5" : "#57d1e8",
                }))}
                emptyLabel="No blogger platform referrals yet in this window. Share a tracked link below or register a partner blog domain."
              />
            </div>
          </div>

          {/* 7x24 UTC Heatmap */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">7 × 24 Activity Heatmap (UTC)</h3>
                <p className="text-[11px] text-slate-400">
                  Peak days &amp; hours when students and bloggers visit your platform.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-0.5">
                <button
                  type="button"
                  onClick={() => setHeatmapMode("all")}
                  className="rounded-md px-2.5 py-1 text-[11px] font-medium"
                  style={{
                    background: heatmapMode === "all" ? "rgba(141,213,195,0.22)" : "transparent",
                    color: heatmapMode === "all" ? "#8dd5c3" : "#94a3b8",
                  }}
                >
                  All Visitors
                </button>
                <button
                  type="button"
                  onClick={() => setHeatmapMode("bloggers")}
                  className="rounded-md px-2.5 py-1 text-[11px] font-medium"
                  style={{
                    background: heatmapMode === "bloggers" ? "rgba(213,187,131,0.22)" : "transparent",
                    color: heatmapMode === "bloggers" ? "#f3dca6" : "#94a3b8",
                  }}
                >
                  Bloggers Only
                </button>
              </div>
            </div>
            <ActivityHeatmapSvg
              matrix={heatmapMode === "all" ? stats.traffic.heatmap : stats.traffic.bloggerHeatmap}
              accent={heatmapMode === "all" ? "#8dd5c3" : "#d5bb83"}
              label={heatmapMode === "all" ? "views" : "blogger views"}
            />
          </div>

          {/* External Referrers + Top Pages */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-6">
              <h3 className="mb-1 text-sm font-semibold text-white">Top External Referrer Domains</h3>
              <p className="mb-3 text-[11px] text-slate-400">
                Click <strong>+ Track Blogger</strong> on any domain to promote it into your verified partner registry (retroactively reclassifies history).
              </p>
              {stats.traffic.topReferrers.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/10 py-6 text-center text-xs text-slate-400">
                  No external referrer domains captured yet in this window.
                </div>
              ) : (
                <div className="space-y-2">
                  {stats.traffic.topReferrers.map((r) => {
                    const alreadyTracked = trackedSet.has(r.domain.toLowerCase());
                    return (
                      <div
                        key={r.domain}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-mono font-medium text-white">{r.domain}</span>
                            {r.isBlogger && (
                              <span className="rounded bg-[#d5bb83]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#f3dca6]">
                                BLOGGER
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {r.sessions} session(s) · {r.conversions} CTA click(s) · {r.channel.replace(/_/g, " ")}
                          </div>
                        </div>
                        {alreadyTracked ? (
                          <span className="shrink-0 text-[10px] font-medium text-[#8dd5c3]">✓ Tracked</span>
                        ) : (
                          <button
                            type="button"
                            disabled={blogSaving}
                            onClick={() => void handleSaveBlogger({ domain: r.domain, name: r.domain })}
                            className="shrink-0 rounded-lg border border-[#d5bb83]/35 bg-[#d5bb83]/10 px-2.5 py-1 text-[10px] font-semibold text-[#f3dca6] hover:bg-[#d5bb83]/20"
                          >
                            + Track Blogger
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-6">
              <h3 className="mb-1 text-sm font-semibold text-white">Top Visited Pages &amp; Sections</h3>
              <p className="mb-3 text-[11px] text-slate-400">
                Views, blogger views, avg active read time, and scroll depth per route.
              </p>
              {stats.traffic.topPages.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/10 py-6 text-center text-xs text-slate-400">
                  No pageviews recorded yet in this window.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.07] text-[10px] uppercase text-slate-400">
                        <th className="py-1.5 pr-2">Route</th>
                        <th className="py-1.5 pr-2 text-right">Views</th>
                        <th className="py-1.5 pr-2 text-right">Bloggers</th>
                        <th className="py-1.5 pr-2 text-right">Time</th>
                        <th className="py-1.5 text-right">Scroll</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {stats.traffic.topPages.slice(0, 12).map((p) => (
                        <tr key={p.path} className="hover:bg-white/[0.025]">
                          <td className="py-2 pr-2">
                            <Link href={p.path} className="font-mono text-[11px] text-white hover:text-[#8dd5c3] hover:underline">
                              {p.path}
                            </Link>
                          </td>
                          <td className="py-2 pr-2 text-right tabular-nums text-white">{p.views}</td>
                          <td className="py-2 pr-2 text-right tabular-nums text-[#f3dca6]">{p.bloggerViews}</td>
                          <td className="py-2 pr-2 text-right tabular-nums text-slate-300">
                            {formatDuration(p.avgDuration)}
                          </td>
                          <td className="py-2 text-right tabular-nums text-slate-400">{p.avgScroll}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Geo + Devices + CTA Clicks + Bots */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">Top Countries</h3>
              <HorizontalBarList
                items={stats.traffic.geoCountries.slice(0, 8).map((c) => ({
                  key: c.code,
                  label: c.name,
                  sublabel: c.bloggers > 0 ? `${c.bloggers} blogger` : undefined,
                  value: c.sessions,
                  color: "#8dd5c3",
                }))}
                emptyLabel="Populated automatically from Vercel Edge geo headers"
              />
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">Top Cities</h3>
              <HorizontalBarList
                items={stats.traffic.geoCities.slice(0, 8).map((c) => ({
                  key: `${c.city}-${c.country}`,
                  label: c.city,
                  sublabel: c.country,
                  value: c.sessions,
                  color: "#57d1e8",
                }))}
                emptyLabel="No city geo data yet"
              />
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">Devices &amp; Browsers</h3>
              <HorizontalBarList
                items={stats.traffic.deviceMix.map((d) => ({
                  key: d.label,
                  label: d.label.charAt(0).toUpperCase() + d.label.slice(1),
                  value: d.count,
                  color: "#7ea8f8",
                }))}
                emptyLabel="No device telemetry yet"
              />
              {stats.traffic.browserMix.length > 0 && (
                <div className="mt-4 border-t border-white/[0.07] pt-3">
                  <div className="mb-2 text-[10px] uppercase tracking-wider text-slate-400">Browsers</div>
                  <div className="flex flex-wrap gap-1.5">
                    {stats.traffic.browserMix.slice(0, 6).map((b) => (
                      <span
                        key={b.label}
                        className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] tabular-nums text-slate-200"
                      >
                        {b.label}: {b.count}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                CTA Clicks ({stats.traffic.totalConversions}) &amp; Bots
              </h3>
              <HorizontalBarList
                items={stats.traffic.ctaClicks.slice(0, 6).map((c) => ({
                  key: c.label,
                  label: c.label,
                  value: c.count,
                  color: "#d5bb83",
                }))}
                emptyLabel="Tracks WhatsApp, Register, Quote, AI, App Download & Service clicks"
              />
              {stats.traffic.botBreakdown.length > 0 && (
                <div className="mt-4 border-t border-white/[0.07] pt-3">
                  <div className="mb-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                    Detected Bots / AI Crawlers
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {stats.traffic.botBreakdown.slice(0, 5).map((b) => (
                      <span
                        key={b.label}
                        className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] tabular-nums text-slate-300"
                      >
                        {b.label}: {b.count}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Partner Blogger Registry (Live CRUD) + Blogger UTM Link Builder */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="rounded-2xl border border-[#d5bb83]/25 bg-[#141c27] p-5 xl:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">Verified Partner Blogger Registry</h3>
                  <p className="text-[11px] text-slate-400">
                    Add campus bloggers, journalists, reviewers, or Substack/Medium authors. Saving automatically
                    reclassifies any matching historical visits.
                  </p>
                </div>
                <span className="rounded-full bg-[#d5bb83]/15 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#f3dca6]">
                  {stats.bloggers.trackedDomains.length} saved
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  value={blogDomain}
                  onChange={(e) => setBlogDomain(e.target.value)}
                  placeholder="Domain (e.g. zimcampusblog.com)"
                  className="rounded-xl border border-white/10 bg-[#0c1119] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#d5bb83] focus:outline-none"
                />
                <input
                  value={blogName}
                  onChange={(e) => setBlogName(e.target.value)}
                  placeholder="Blogger / Publication Name"
                  className="rounded-xl border border-white/10 bg-[#0c1119] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#d5bb83] focus:outline-none"
                />
                <select
                  value={blogCategory}
                  onChange={(e) => setBlogCategory(e.target.value)}
                  className="rounded-xl border border-white/10 bg-[#0c1119] px-3 py-2 text-xs text-white focus:border-[#d5bb83] focus:outline-none"
                >
                  <option>Education Blogger</option>
                  <option>Campus Publication</option>
                  <option>Academic Newsletter</option>
                  <option>Tech / EdTech Press</option>
                  <option>Career / Student Creator</option>
                  <option>Research Columnist</option>
                  <option>Partner Affiliate Blog</option>
                </select>
                <input
                  value={blogHandle}
                  onChange={(e) => setBlogHandle(e.target.value)}
                  placeholder="Contact / @handle (optional)"
                  className="rounded-xl border border-white/10 bg-[#0c1119] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#d5bb83] focus:outline-none"
                />
                <input
                  value={blogUtmTag}
                  onChange={(e) => setBlogUtmTag(e.target.value)}
                  placeholder="UTM tag (e.g. zimcampus)"
                  className="rounded-xl border border-white/10 bg-[#0c1119] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#d5bb83] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={blogSaving}
                  onClick={() => void handleSaveBlogger()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#d5bb83] px-3 py-2 text-xs font-semibold text-[#0c1119] transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{blogSaving ? "Saving…" : "Add Blogger Domain"}</span>
                </button>
              </div>
              <input
                value={blogNotes}
                onChange={(e) => setBlogNotes(e.target.value)}
                placeholder="Notes (e.g. featured article date, agreed link placement — optional)"
                className="mt-2 w-full rounded-xl border border-white/10 bg-[#0c1119] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#d5bb83] focus:outline-none"
              />

              <div className="mt-4 space-y-2">
                {stats.bloggers.trackedDomains.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/10 py-5 text-center text-xs text-slate-400">
                    No custom blogger domains saved yet. Built-in detection for 60+ global blog/editorial platforms
                    (Medium, Substack, WordPress, Ghost, Blogger, Feedly, Dev.to, Hashnode, etc.) is already running live.
                  </div>
                ) : (
                  stats.bloggers.trackedDomains.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-white">{b.blogger_name}</span>
                          <span className="font-mono text-[11px] text-[#f3dca6]">{b.domain}</span>
                          <span className="rounded bg-white/[0.08] px-1.5 py-0.5 text-[10px] text-slate-300">
                            {b.category}
                          </span>
                          {b.liveNow > 0 && (
                            <span className="rounded-full bg-[#8dd5c3]/20 px-2 py-0.5 text-[10px] font-bold text-[#8dd5c3]">
                              ● {b.liveNow} live
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          {b.sessions} session(s) · {b.pageviews} views · {b.conversions} CTA
                          {b.utm_tag ? ` · utm:${b.utm_tag}` : ""}
                          {b.contact_handle ? ` · ${b.contact_handle}` : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={blogSaving}
                        onClick={() => void handleDeleteBlogger(b)}
                        aria-label={`Remove ${b.domain}`}
                        className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:border-[#f1a6a6]/50 hover:text-[#f1a6a6]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Blogger Attribution Link Builder */}
            <div className="rounded-2xl border border-[#8dd5c3]/25 bg-[#141c27] p-5 xl:col-span-5">
              <div className="mb-3 flex items-center gap-2">
                <Link2 className="h-4 w-4 text-[#8dd5c3]" />
                <div>
                  <h3 className="text-sm font-semibold text-white">Blogger Attribution Link Builder</h3>
                  <p className="text-[11px] text-slate-400">
                    Share these links with bloggers &amp; newsletters for 100% verified attribution — even from WhatsApp or private apps.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-300">Target Landing Page</label>
                  <select
                    value={utmPath}
                    onChange={(e) => setUtmPath(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0c1119] px-3 py-2 text-xs text-white focus:border-[#8dd5c3] focus:outline-none"
                  >
                    {LANDING_PATHS.map((lp) => (
                      <option key={lp.path} value={lp.path}>
                        {lp.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-slate-300">Blogger Name / Slug</label>
                  <input
                    value={utmBloggerSlug}
                    onChange={(e) => setUtmBloggerSlug(e.target.value)}
                    placeholder="e.g. campus_diary_zw"
                    className="w-full rounded-xl border border-white/10 bg-[#0c1119] px-3 py-2 text-xs text-white focus:border-[#8dd5c3] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-slate-300">Campaign Name</label>
                  <input
                    value={utmCampaign}
                    onChange={(e) => setUtmCampaign(e.target.value)}
                    placeholder="e.g. dissertation_guide_2026"
                    className="w-full rounded-xl border border-white/10 bg-[#0c1119] px-3 py-2 text-xs text-white focus:border-[#8dd5c3] focus:outline-none"
                  />
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0c1119] p-3">
                  <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400">
                    <span>Generated Tracking Link</span>
                    <span className="text-[#8dd5c3]">
                      {utmPreviewCheck.isBlogger
                        ? `✓ Verified Blogger (${utmPreviewCheck.bloggerConfidence})`
                        : "Standard"}
                    </span>
                  </div>
                  <div className="break-all font-mono text-[11px] text-[#c7f2e6]">{builtBloggerUrl}</div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void copyBuiltUrl()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#8dd5c3] px-3 py-1.5 text-[11px] font-semibold text-[#081217] hover:opacity-90"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{copiedUrl ? "Copied!" : "Copy Link"}</span>
                    </button>
                    <a
                      href={builtBloggerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/[0.06]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Test Live Visit</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: FINANCIAL & IFRS INTELLIGENCE
         ===================================================================== */}
      {tab === "finance" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.09] bg-[#141c27] p-4">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl"
                style={{
                  background: books.tbBalanced ? "rgba(141,213,195,0.16)" : "rgba(241,166,166,0.16)",
                  color: books.tbBalanced ? "#8dd5c3" : "#f1a6a6",
                }}
              >
                {books.tbBalanced ? <CheckCircle2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
              </div>
              <div>
                <div className="text-sm font-semibold text-white">
                  General Ledger Trial Balance:{" "}
                  <span style={{ color: books.tbBalanced ? "#8dd5c3" : "#f1a6a6" }}>
                    {books.tbBalanced ? "BALANCED (IAS 1 / 7 / 16 / 21)" : "OUT OF BALANCE"}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Currency: <strong>{cur}</strong> · IFRS Checks Passed:{" "}
                  <strong>
                    {stats.finance.passedConcepts}/{stats.finance.totalConcepts}
                  </strong>{" "}
                  · Reviewed COA: <strong>{books.activeReviewedCount}</strong> · Posted Journals:{" "}
                  <strong>{books.postedJournalsCount}</strong> · Draft/Approved:{" "}
                  <strong>{books.draftJournalsCount + books.approvedJournalsCount}</strong> · Closed Periods:{" "}
                  <strong>{books.closedPeriodsCount}</strong>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/finance/ledger" className="rounded-lg border border-[#8dd5c3]/40 bg-[#8dd5c3]/15 px-3 py-1.5 text-xs font-semibold text-[#8dd5c3]">
                General Ledger →
              </Link>
              <Link href="/finance/cash-flow" className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]">
                Cash Flow (IAS 7)
              </Link>
              <Link href="/finance/equity" className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]">
                Equity (IAS 1)
              </Link>
              <Link href="/finance/receipts" className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]">
                Proofs ({stats.finance.pendingPaymentSubmissionsCount})
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "GL Revenue", val: fmtMoney(books.totalRevenue, cur), sub: `Subledger billed: ${fmtMoney(stats.finance.totalInvoiced, cur)}`, col: "#8dd5c3" },
              { label: "GL Expenses", val: fmtMoney(books.totalExpenses, cur), sub: `Monthly burn: ${fmtMoney(stats.finance.monthlyBurnRate, cur)}`, col: "#f1a6a6" },
              {
                label: "GL Net Surplus / Deficit",
                val: fmtMoney(books.netProfitPeriod, cur),
                sub: stats.finance.netMarginPct !== null ? `Net margin: ${stats.finance.netMarginPct.toFixed(1)}%` : "No posted revenue yet",
                col: books.netProfitPeriod >= 0 ? "#8dd5c3" : "#f1a6a6",
              },
              {
                label: "GL Cash & Runway",
                val: fmtMoney(books.totalCashBalance, cur),
                sub: stats.finance.cashRunwayMonths !== null ? `Runway ~${stats.finance.cashRunwayMonths.toFixed(1)} months` : `Receipts (${rangeTag}): ${fmtMoney(stats.finance.curReceiptsSum, cur)}`,
                col: "#7ea8f8",
              },
              {
                label: "Accounts Receivable",
                val: fmtMoney(stats.finance.totalOutstandingAR, cur),
                sub: `Overdue: ${fmtMoney(stats.finance.totalOverdueAR, cur)} · Coll: ${stats.finance.collectionRate !== null ? stats.finance.collectionRate.toFixed(1) + "%" : "—"}`,
                col: "#d5bb83",
              },
              {
                label: "Working Capital",
                val: fmtMoney(books.workingCapital, cur),
                sub: `Current ratio: ${books.currentRatio !== null ? books.currentRatio.toFixed(2) + "×" : "—"}`,
                col: "#57d1e8",
              },
              {
                label: "Debt-to-Equity",
                val: books.debtToEquityRatio !== null ? `${books.debtToEquityRatio.toFixed(2)}×` : "—",
                sub: `Equity: ${fmtMoney(books.totalEquityWithEarnings, cur)}`,
                col: "#c09cf5",
              },
              {
                label: "Pending Payment Proofs",
                val: String(stats.finance.pendingPaymentSubmissionsCount),
                sub: fmtMoney(stats.finance.pendingPaymentSum, cur),
                col: stats.finance.pendingPaymentSubmissionsCount > 0 ? "#f1a6a6" : "#8dd5c3",
              },
            ].map((k) => (
              <div key={k.label} className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-4">
                <div className="text-[11px] text-slate-400">{k.label}</div>
                <div className="mt-1.5 truncate text-xl font-bold tabular-nums" style={{ color: k.col }}>
                  {k.val}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">IAS 1 Statement of Financial Position Snapshot</h3>
                <Link href="/finance/balance-sheet" className="text-[11px] text-[#8dd5c3] hover:underline">
                  Full BS →
                </Link>
              </div>
              <div className="space-y-2.5 text-xs">
                {[
                  { label: "Current Assets", val: books.totalCurrentAssets, col: "#8dd5c3" },
                  { label: "Non-Current Assets", val: books.totalNonCurrentAssets, col: "#57d1e8" },
                  { label: "Current Liabilities", val: books.totalCurrentLiabilities, col: "#f1a6a6" },
                  { label: "Non-Current Liabilities", val: books.totalNonCurrentLiabilities, col: "#f4b97f" },
                  { label: "Total Equity (incl. Earnings)", val: books.totalEquityWithEarnings, col: "#d5bb83" },
                ].map((row) => {
                  const maxRef = Math.max(1, books.totalAssets, Math.abs(books.totalLiabilitiesAndEquity));
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-300">{row.label}</span>
                        <span className="font-semibold tabular-nums text-white">{fmtMoney(row.val, cur)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, row.val !== 0 ? Math.max(4, (Math.abs(row.val) / maxRef) * 100) : 0)}%`,
                            background: row.col,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="mt-3 flex justify-between border-t border-white/[0.08] pt-2.5 text-xs font-semibold">
                  <span className="text-slate-200">Assets = Liabilities + Equity</span>
                  <span className="tabular-nums text-[#8dd5c3]">
                    {fmtMoney(books.totalAssets, cur)} = {fmtMoney(books.totalLiabilitiesAndEquity, cur)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Accounts Receivable Aging Schedule</h3>
                <Link href="/finance/invoices" className="text-[11px] text-[#8dd5c3] hover:underline">
                  Invoices →
                </Link>
              </div>
              <HorizontalBarList
                items={stats.finance.arAging.map((b) => ({
                  key: b.label,
                  label: b.label,
                  sublabel: `${b.count} invoice(s)`,
                  value: b.amount,
                  color: b.color,
                  href: "/finance/invoices",
                }))}
                valueFormatter={(v) => fmtMoney(v, cur)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">Expense Categories</h3>
              <HorizontalBarList
                items={stats.finance.expenseCategories.map((e) => ({
                  key: e.category,
                  label: e.category,
                  sublabel: `${e.count} item(s)`,
                  value: e.amount,
                  color: "#f1a6a6",
                  href: "/finance/expenses",
                }))}
                valueFormatter={(v) => fmtMoney(v, cur)}
                emptyLabel="No recorded expenses yet"
              />
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">Payment Methods Mix</h3>
              <HorizontalBarList
                items={stats.finance.receiptMethods.map((m) => ({
                  key: m.method,
                  label: m.method,
                  sublabel: `${m.count} receipt(s)`,
                  value: m.amount,
                  color: "#8dd5c3",
                  href: "/finance/receipts",
                }))}
                valueFormatter={(v) => fmtMoney(v, cur)}
                emptyLabel="No verified receipts yet"
              />
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                IAS 7 Cash Flow &amp; Controls
              </h3>
              <div className="space-y-2 text-xs">
                {[
                  { label: "Operating Cash Flow", val: fmtMoney(books.operatingCash, cur), href: "/finance/cash-flow" },
                  { label: "Investing Cash Flow", val: fmtMoney(books.investingCash, cur), href: "/finance/cash-flow" },
                  { label: "Financing Cash Flow", val: fmtMoney(books.financingCash, cur), href: "/finance/cash-flow" },
                  { label: "Quote Acceptance Rate", val: stats.finance.quoteAcceptanceRate !== null ? `${stats.finance.quoteAcceptanceRate.toFixed(1)}%` : "—", href: "/finance/quotes" },
                  { label: "Average Order Value", val: stats.finance.avgOrderValue > 0 ? fmtMoney(stats.finance.avgOrderValue, cur) : "—", href: "/finance/invoices" },
                  { label: "Bank Reconciliations", val: String(stats.finance.reconciliationsCount), href: "/finance/reconciliation" },
                ].map((c) => (
                  <Link
                    key={c.label}
                    href={c.href}
                    className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 hover:border-white/20"
                  >
                    <span className="text-slate-300">{c.label}</span>
                    <span className="font-bold tabular-nums text-white">{c.val}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4: OPERATIONS & SLA
         ===================================================================== */}
      {tab === "operations" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              { label: "Total Orders", val: String(stats.operations.totalOrders), sub: `${stats.operations.windowOrders} in ${rangeTag}`, col: "#ffffff" },
              { label: "Active In-Flight", val: String(stats.operations.activeOrdersCount), sub: `${stats.operations.unassignedOrdersCount} unassigned`, col: "#7ea8f8" },
              { label: "Due ≤ 48h / Overdue", val: `${stats.operations.sla.due48h} / ${stats.operations.sla.overdue}`, sub: `${stats.operations.sla.due7d} due within 7d`, col: stats.operations.sla.overdue > 0 ? "#f1a6a6" : "#8dd5c3" },
              { label: "Needing Review", val: String(stats.operations.ordersNeedingReviewCount), sub: `${stats.operations.flaggedOrdersCount} integrity flagged`, col: "#d5bb83" },
              { label: "Open Enquiries", val: String(stats.operations.openEnquiriesCount), sub: `${stats.operations.totalEnquiries} all-time`, col: "#57d1e8" },
            ].map((k) => (
              <div key={k.label} className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-4">
                <div className="text-[11px] text-slate-400">{k.label}</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums" style={{ color: k.col }}>{k.val}</div>
                <div className="mt-1 text-[11px] text-slate-400">{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-5">
              <h3 className="mb-3 text-sm font-semibold text-white">Order Status Distribution</h3>
              <DonutChartSvg
                slices={stats.operations.orderStatusMix.map((s) => ({
                  key: s.label,
                  label: s.label.replace(/_/g, " "),
                  value: s.count,
                  color: ORDER_STATUS_COLORS[s.label] || "#8dd5c3",
                }))}
                centerLabel="Orders"
                centerValue={String(stats.operations.totalOrders)}
              />
              <div className="mt-4 rounded-xl bg-white/[0.03] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Service Demand Concentration (HHI)</span>
                  <span className="font-bold tabular-nums text-white">{stats.concentration.services.hhi}</span>
                </div>
                <div className="mt-0.5 text-[10px] capitalize text-[#d5bb83]">
                  Level: {stats.concentration.services.level}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5 xl:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Service Catalog &amp; Demand ({stats.contentAndGov.activeServicesCount}/{stats.contentAndGov.totalServices} active)
                </h3>
                <Link href="/admin/services" className="text-[11px] text-[#8dd5c3] hover:underline">
                  Edit services →
                </Link>
              </div>
              <HorizontalBarList
                items={stats.operations.serviceDemand.map((s) => ({
                  key: s.service,
                  label: s.service,
                  value: s.orders,
                  color: "#8dd5c3",
                  href: "/admin/orders",
                }))}
                emptyLabel="No orders mapped to services yet."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">Academic Levels</h3>
              <HorizontalBarList
                items={stats.operations.academicLevelMix.map((l) => ({
                  key: l.label,
                  label: l.label,
                  value: l.count,
                  color: "#c09cf5",
                }))}
              />
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                Tutor &amp; QA Productivity
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between rounded-lg bg-white/[0.025] px-3 py-2">
                  <span className="text-slate-300">Logged Delivery Hours</span>
                  <span className="font-bold tabular-nums text-white">{stats.operations.totalLoggedHours} h</span>
                </div>
                <div className="flex justify-between rounded-lg bg-white/[0.025] px-3 py-2">
                  <span className="text-slate-300">Reviews Approved / Total</span>
                  <span className="font-bold tabular-nums text-white">
                    {stats.operations.approvedReviews} / {stats.operations.totalReviews}
                  </span>
                </div>
                <div className="flex justify-between rounded-lg bg-white/[0.025] px-3 py-2">
                  <span className="text-slate-300">Milestones Completed</span>
                  <span className="font-bold tabular-nums text-[#8dd5c3]">
                    {stats.operations.completedMilestones} / {stats.operations.totalMilestones}
                  </span>
                </div>
                <div className="flex justify-between rounded-lg bg-white/[0.025] px-3 py-2">
                  <span className="text-slate-300">Upcoming Appointments</span>
                  <span className="font-bold tabular-nums text-[#7ea8f8]">
                    {stats.operations.upcomingAppointmentsCount}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                File Vault &amp; Content Studio
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between rounded-lg bg-white/[0.025] px-3 py-2">
                  <span className="text-slate-300">Private Vault Files</span>
                  <span className="font-bold tabular-nums text-white">
                    {stats.operations.vaultFilesCount} ({formatBytes(stats.operations.vaultBytes)})
                  </span>
                </div>
                <div className="flex justify-between rounded-lg bg-white/[0.025] px-3 py-2">
                  <span className="text-slate-300">Published Blog Articles</span>
                  <span className="font-bold tabular-nums text-[#8dd5c3]">
                    {stats.contentAndGov.publishedPostsCount} ({stats.contentAndGov.draftPostsCount} drafts)
                  </span>
                </div>
                <div className="flex justify-between rounded-lg bg-white/[0.025] px-3 py-2">
                  <span className="text-slate-300">Active FAQs / Testimonials</span>
                  <span className="font-bold tabular-nums text-white">
                    {stats.contentAndGov.activeFaqsCount} / {stats.contentAndGov.verifiedTestimonialsCount}
                    {stats.contentAndGov.avgTestimonialRating !== null
                      ? ` (${stats.contentAndGov.avgTestimonialRating.toFixed(1)}★)`
                      : ""}
                  </span>
                </div>
                <div className="flex justify-between rounded-lg bg-white/[0.025] px-3 py-2">
                  <span className="text-slate-300">Unread Client Messages</span>
                  <span className="font-bold tabular-nums text-[#d5bb83]">{stats.operations.unreadMessages}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 5: PEOPLE, PAYROLL & FIXED ASSETS
         ===================================================================== */}
      {tab === "people" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: "Platform Accounts",
                val: String(stats.people.totalProfiles),
                sub: `${stats.people.activeProfilesCount} active · ${stats.people.suspendedProfilesCount} suspended · +${stats.people.windowSignups} in ${rangeTag}`,
                col: "#8dd5c3",
              },
              {
                label: "Employee Register",
                val: String(stats.people.activeEmployeesCount),
                sub: `${stats.people.linkedEmployeesCount} linked to auth (${stats.people.totalEmployees} total)`,
                col: "#7ea8f8",
              },
              {
                label: "Monthly Payroll Baseline",
                val: fmtMoney(stats.people.totalBasePayrollMonthly, cur),
                sub: `${stats.people.payrollRunsCount} run(s) · Latest CTC ${fmtMoney(stats.people.latestPayrollCtc, cur)}`,
                col: "#d5bb83",
              },
              {
                label: "Fixed Assets NBV (IAS 16)",
                val: fmtMoney(stats.assets.totalNbv, cur),
                sub: `${stats.assets.activeCount} active · Accum Depr ${fmtMoney(stats.assets.totalAccDepr, cur)}`,
                col: "#c09cf5",
              },
            ].map((k) => (
              <div key={k.label} className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-4">
                <div className="text-[11px] text-slate-400">{k.label}</div>
                <div className="mt-1.5 truncate text-xl font-bold tabular-nums" style={{ color: k.col }}>{k.val}</div>
                <div className="mt-1 text-[11px] text-slate-400">{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  20-Role Enterprise RBAC Matrix ({stats.people.enabledPermissions}/{stats.people.totalPermissions} permissions enabled)
                </h3>
                <p className="text-[11px] text-slate-400">
                  All 20 database roles across leadership, employees, academic delivery, and external learners.
                </p>
              </div>
              <div className="flex gap-2">
                <Link href="/admin/manage/access" className="rounded-lg border border-[#8dd5c3]/40 bg-[#8dd5c3]/15 px-3 py-1.5 text-xs font-semibold text-[#8dd5c3]">
                  Edit Permissions →
                </Link>
                <Link href="/finance/payroll" className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200">
                  Open Payroll →
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {ROLE_CATALOG.map((meta) => {
                const count = roleCountLookup.get(meta.key) || 0;
                const perms = rolePermLookup.get(meta.key) || 0;
                return (
                  <div
                    key={meta.key}
                    className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-white">{meta.label}</div>
                      <div className="text-[10px] capitalize text-slate-400">
                        {meta.category} · {perms} perm{perms === 1 ? "" : "s"}
                      </div>
                    </div>
                    <span
                      className="rounded-full px-2 py-0.5 text-xs font-bold tabular-nums"
                      style={{
                        background: count > 0 ? "rgba(141,213,195,0.18)" : "rgba(255,255,255,0.05)",
                        color: count > 0 ? "#8dd5c3" : "#64748b",
                      }}
                    >
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Headcount by Department</h3>
                <Link href="/finance/payroll" className="text-[11px] text-[#8dd5c3] hover:underline">
                  Employee Register →
                </Link>
              </div>
              <HorizontalBarList
                items={stats.people.employeeDepartments.map((d) => ({
                  key: d.label,
                  label: d.label,
                  value: d.count,
                  color: "#7ea8f8",
                  href: "/finance/payroll",
                }))}
                emptyLabel="No employees added yet — open Payroll & Employees to onboard staff."
              />
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Fixed Assets Condition &amp; Split (IAS 16)</h3>
                <Link href="/finance/assets" className="text-[11px] text-[#8dd5c3] hover:underline">
                  Asset Register →
                </Link>
              </div>
              <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-white/[0.03] p-2">
                  <div className="text-sm font-bold tabular-nums text-white">{stats.assets.currentCount}</div>
                  <div className="text-[10px] text-slate-400">Current</div>
                </div>
                <div className="rounded-lg bg-white/[0.03] p-2">
                  <div className="text-sm font-bold tabular-nums text-white">{stats.assets.nonCurrentCount}</div>
                  <div className="text-[10px] text-slate-400">Non-Current</div>
                </div>
                <div className="rounded-lg bg-white/[0.03] p-2">
                  <div className="text-sm font-bold tabular-nums text-[#d5bb83]">{stats.assets.unlinkedGlCount}</div>
                  <div className="text-[10px] text-slate-400">Unlinked GL</div>
                </div>
              </div>
              <HorizontalBarList
                items={stats.assets.conditionMix.map((a) => ({
                  key: a.label,
                  label: a.label.charAt(0).toUpperCase() + a.label.slice(1),
                  value: a.count,
                  color: "#c09cf5",
                  href: "/finance/assets",
                }))}
                emptyLabel="No fixed assets registered yet — open Asset Register to add equipment."
              />
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 6: GOVERNANCE, COMMS & DIAGNOSTICS
         ===================================================================== */}
      {tab === "governance" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Live Notification Delivery Channels</h3>
                <p className="text-[11px] text-slate-400">
                  Real runtime environment configuration — external channels stay transparently marked until API keys are added.
                </p>
              </div>
              <Link href="/admin/notifications" className="rounded-lg border border-[#8dd5c3]/40 bg-[#8dd5c3]/15 px-3 py-1.5 text-xs font-semibold text-[#8dd5c3]">
                Notifications Centre →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  name: "In-App Alerts",
                  ready: payload.providerStatus.inApp,
                  detail: `${stats.contentAndGov.totalNotifications} logged · ${stats.contentAndGov.unreadNotifications} unread`,
                },
                {
                  name: "Web Push (VAPID)",
                  ready: payload.providerStatus.webPush,
                  detail: payload.providerStatus.webPush
                    ? `${stats.contentAndGov.pushSubscriptionsCount} device subscription(s)`
                    : "Missing VAPID keys",
                },
                {
                  name: "Email Provider",
                  ready: payload.providerStatus.email,
                  detail: payload.providerStatus.email
                    ? `Active (${payload.providerStatus.emailProvider})`
                    : "Not yet configured in Vercel envs",
                },
                {
                  name: "WhatsApp API",
                  ready: payload.providerStatus.whatsapp,
                  detail: payload.providerStatus.whatsapp
                    ? `Active (${payload.providerStatus.whatsappProvider})`
                    : "Not yet configured in Vercel envs",
                },
              ].map((ch) => (
                <div
                  key={ch.name}
                  className="rounded-xl border p-3.5"
                  style={{
                    borderColor: ch.ready ? "rgba(141,213,195,0.3)" : "rgba(213,187,131,0.28)",
                    background: ch.ready ? "rgba(141,213,195,0.06)" : "rgba(213,187,131,0.05)",
                  }}
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-white">
                    <span>{ch.name}</span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[9px] uppercase tracking-wider"
                      style={{
                        background: ch.ready ? "rgba(141,213,195,0.2)" : "rgba(213,187,131,0.2)",
                        color: ch.ready ? "#8dd5c3" : "#f3dca6",
                      }}
                    >
                      {ch.ready ? "Live" : "Awaiting Key"}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-300">{ch.detail}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                Notification Dispatches ({stats.contentAndGov.totalDispatches})
              </h3>
              <HorizontalBarList
                items={stats.contentAndGov.dispatchByChannel.map((d) => ({
                  key: d.channel,
                  label: d.channel.replace(/_/g, " ").toUpperCase(),
                  sublabel: `sent:${d.sent} fallback:${d.fallback} fail:${d.failed}`,
                  value: d.total,
                  color: d.failed > 0 ? "#f1a6a6" : "#8dd5c3",
                }))}
              />
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                Governance &amp; Policies
              </h3>
              <div className="space-y-2 text-xs">
                {[
                  { label: "Active Policies", val: stats.contentAndGov.activePoliciesCount, href: "/admin/policies" },
                  { label: "Policy Acknowledgements", val: stats.contentAndGov.policyAcknowledgementsCount, href: "/admin/policies" },
                  { label: "Workspace Decisions Logged", val: stats.contentAndGov.decisionsCount, href: "/admin/governance" },
                  { label: "Pending Decisions", val: stats.contentAndGov.pendingDecisionsCount, href: "/admin/governance" },
                  { label: "Open Complaints", val: stats.operations.openComplaintsCount, href: "/admin/complaints" },
                  { label: "Audit Trail / History Rows", val: stats.contentAndGov.auditLogsCount + stats.contentAndGov.workspaceHistoryCount, href: "/admin/audit-logs" },
                ].map((row) => (
                  <Link
                    key={row.label}
                    href={row.href}
                    className="flex items-center justify-between rounded-lg bg-white/[0.025] px-3 py-2 hover:bg-white/[0.05]"
                  >
                    <span className="text-slate-300">{row.label}</span>
                    <span className="font-bold tabular-nums text-white">{row.val}</span>
                  </Link>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                Six-Pillar Score Evidence
              </h3>
              <div className="space-y-2.5">
                {stats.health.pillars.map((p) => {
                  const col = p.status === "strong" ? "#8dd5c3" : p.status === "early" ? "#d5bb83" : "#f1a6a6";
                  return (
                    <Link
                      key={p.key}
                      href={p.href}
                      className="block rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5 hover:border-white/20"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-white">{p.label}</span>
                        <span className="font-bold tabular-nums" style={{ color: col }}>
                          {p.score}/{p.max}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">{p.basis}</div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 7: PREDICTIVE ANALYTICS, ANOMALIES & WHAT-IF SIMULATOR
         ===================================================================== */}
      {tab === "forecast" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
            <div className="mb-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <TrendingUp className="h-4 w-4 text-[#8dd5c3]" />
                Ordinary Least Squares (OLS) Statistical Forecasts
              </h2>
              <p className="text-[11px] text-slate-400">
                Fitted strictly on your real database history ({stats.windowLabel}). Clearly reports when sample depth is still early.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {stats.forecasts.map((f) => {
                const isCur = f.unit === "currency";
                return (
                  <div key={f.metric} className="rounded-xl border border-white/[0.08] bg-[#0c1119]/75 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-white">{f.metric}</span>
                      <span className="shrink-0 rounded bg-white/[0.07] px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-300">
                        {f.confidenceLabel}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-[10px] text-slate-400">Current Avg</div>
                        <div className="text-lg font-bold tabular-nums text-[#8dd5c3]">
                          {isCur ? fmtCompactMoney(f.currentAvg, cur) : f.currentAvg.toFixed(1)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">30-Day Proj.</div>
                        <div className="text-lg font-bold tabular-nums text-[#d5bb83]">
                          {f.ready
                            ? isCur
                              ? fmtCompactMoney(f.projectedNext30Days, cur)
                              : Math.round(f.projectedNext30Days).toLocaleString()
                            : "—"}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2 text-[10px] tabular-nums text-slate-400">
                      <span>R²: {f.rSquared.toFixed(2)}</span>
                      <span>
                        Slope: {f.slopePerBucket >= 0 ? "+" : ""}
                        {f.slopePerBucket.toFixed(2)}
                      </span>
                      <span className="uppercase">{f.direction}</span>
                    </div>
                    <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">{f.reason}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
            <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-white">
              <Zap className="h-4 w-4 text-[#d5bb83]" />
              Z-Score Statistical Anomaly Detector (|z| ≥ 2.0σ)
            </h3>
            <p className="mb-3 text-[11px] text-slate-400">
              Automatically flags unusual surges or drops across visitors, blogger referrals, orders, and receipts.
            </p>
            {stats.anomalies.length === 0 ? (
              <div className="rounded-xl border border-[#8dd5c3]/20 bg-[#8dd5c3]/[0.05] px-4 py-4 text-xs text-slate-300">
                <strong className="text-[#8dd5c3]">0 anomalies detected</strong> in the current {stats.windowLabel} window.
                When a blogger article spikes traffic beyond 2 standard deviations, it highlights here automatically.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {stats.anomalies.map((a, i) => (
                  <div
                    key={`${a.metric}-${a.bucketLabel}-${i}`}
                    className="rounded-xl border p-3 text-xs"
                    style={{
                      borderColor: a.severity === "spike" ? "rgba(141,213,195,0.35)" : "rgba(241,166,166,0.35)",
                      background: a.severity === "spike" ? "rgba(141,213,195,0.07)" : "rgba(241,166,166,0.07)",
                    }}
                  >
                    <div className="flex items-center justify-between font-semibold text-white">
                      <span>
                        {a.metric} · {a.bucketLabel}
                      </span>
                      <span className="tabular-nums text-[#d5bb83]">
                        z = {a.zScore > 0 ? "+" : ""}
                        {a.zScore}σ
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-300">
                      Observed <strong>{a.value}</strong> vs baseline mean <strong>{a.mean}</strong> ({a.severity}).
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#7ea8f8]/30 bg-[#141c27] p-5">
            <div className="mb-4">
              <div className="inline-flex items-center gap-1.5 rounded bg-[#7ea8f8]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#b7d0ff]">
                <Sliders className="h-3 w-3" /> Interactive Decision Simulator · Not Live Ledger
              </div>
              <h3 className="mt-1 text-base font-semibold text-white">
                Blogger Partnership &amp; Revenue Unit-Economics Model
              </h3>
              <p className="text-[11px] text-slate-400">
                Drag sliders to stress-test the revenue impact of onboarding education bloggers before committing budget.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-6">
                {[
                  { label: "Active Blogger Partners", val: simBloggers, set: setSimBloggers, min: 1, max: 50, step: 1, fmt: `${simBloggers} bloggers` },
                  { label: "Avg Monthly Visits per Blogger", val: simVisitsPerBlogger, set: setSimVisitsPerBlogger, min: 20, max: 2000, step: 20, fmt: `${simVisitsPerBlogger} visits` },
                  { label: "Visitor → Paid Order Conversion %", val: simConvPct, set: setSimConvPct, min: 0.5, max: 15, step: 0.5, fmt: `${simConvPct.toFixed(1)}%` },
                  { label: `Average Order Value (${cur})`, val: simAvgOrder, set: setSimAvgOrder, min: 10, max: 500, step: 5, fmt: `${cur} ${simAvgOrder}` },
                  { label: `Monthly Cost / Commission per Blogger (${cur})`, val: simCostPerBlogger, set: setSimCostPerBlogger, min: 0, max: 250, step: 5, fmt: `${cur} ${simCostPerBlogger}` },
                ].map((sl) => (
                  <div key={sl.label}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-slate-300">{sl.label}</span>
                      <span className="font-semibold tabular-nums text-white">{sl.fmt}</span>
                    </div>
                    <input
                      type="range"
                      min={sl.min}
                      max={sl.max}
                      step={sl.step}
                      value={sl.val}
                      onChange={(e) => sl.set(Number(e.target.value))}
                      className="h-2 w-full cursor-pointer accent-[#8dd5c3]"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 lg:col-span-6">
                {[
                  { label: "Simulated Monthly Visits", val: simMonthlyVisits.toLocaleString(), col: "#7ea8f8" },
                  { label: "Simulated New Orders / Mo", val: simNewOrders.toLocaleString(), col: "#c09cf5" },
                  { label: "Projected Gross Revenue / Mo", val: fmtMoney(simGrossRev, cur), col: "#8dd5c3" },
                  { label: "Blogger Program Cost / Mo", val: fmtMoney(simBloggerCost, cur), col: "#f1a6a6" },
                  { label: "Net Monthly Contribution", val: fmtMoney(simNetContrib, cur), col: simNetContrib >= 0 ? "#8dd5c3" : "#f1a6a6" },
                  { label: "Simulated Marketing ROI", val: simRoiPct !== null ? `${simRoiPct.toFixed(0)}%` : "Organic (∞)", col: "#d5bb83" },
                ].map((out) => (
                  <div key={out.label} className="rounded-xl border border-white/[0.08] bg-[#0c1119]/80 p-3.5">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">{out.label}</div>
                    <div className="mt-1.5 text-lg font-bold tabular-nums" style={{ color: out.col }}>
                      {out.val}
                    </div>
                  </div>
                ))}
                <div className="col-span-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-xs text-slate-300">
                  {simBreakEvenBloggers !== null ? (
                    <>
                      Against your live monthly cost baseline ({fmtMoney(simFixedBurn, cur)}), this scenario breaks even
                      at roughly{" "}
                      <strong className="text-[#8dd5c3]">{simBreakEvenBloggers} active blogger partner(s)</strong>.
                    </>
                  ) : (
                    <>
                      Live monthly fixed burn baseline is currently <strong>{fmtMoney(simFixedBurn, cur)}</strong>. Add
                      employee salaries or operating expenses to calculate live break-even blogger count.
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 8: EVERY CORNER OF THE APP
         ===================================================================== */}
      {tab === "corners" && (
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#141c27] p-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Compass className="h-4 w-4 text-[#8dd5c3]" />
                Every Corner of Academic Support Platform ({stats.appCorners.length} Connected Routes)
              </h2>
              <p className="text-[11px] text-slate-400">
                Real-time metrics, traffic counts, and deep links to every public page, operational module, and IFRS ledger screen.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                value={cornerQuery}
                onChange={(e) => setCornerQuery(e.target.value)}
                placeholder="Search any route or module…"
                className="w-full rounded-xl border border-white/10 bg-[#0c1119] py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#8dd5c3] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {cornerGroups.map((grp) => {
              const count = grp === "All" ? stats.appCorners.length : stats.appCorners.filter((c) => c.group === grp).length;
              const active = cornerGroup === grp;
              return (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setCornerGroup(grp)}
                  className="rounded-full border px-3 py-1 text-[11px] font-medium transition-colors"
                  style={{
                    borderColor: active ? "rgba(141,213,195,0.45)" : "rgba(255,255,255,0.1)",
                    background: active ? "rgba(141,213,195,0.16)" : "rgba(255,255,255,0.03)",
                    color: active ? "#8dd5c3" : "#cbd5e1",
                  }}
                >
                  {grp} <span className="ml-1 tabular-nums opacity-70">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredCorners.map((c) => {
              const pill = cornerBadge(c.status);
              return (
                <Link
                  key={c.id}
                  href={c.href}
                  className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#141c27] p-4 transition-all hover:-translate-y-0.5 hover:border-[#8dd5c3]/45 hover:bg-[#172130]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[10px] font-medium uppercase tracking-wider text-slate-400">
                        {c.group}
                      </span>
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                        style={{ background: pill.bg, color: pill.fg }}
                      >
                        {pill.label}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white group-hover:text-[#8dd5c3]">{c.title}</h3>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#8dd5c3]" />
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{c.description}</p>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold tabular-nums text-white">{c.primaryMetric}</div>
                      <div className="truncate text-[10px] text-slate-400">{c.secondaryMetric}</div>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500">{c.href}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 9: LIVE UNIFIED EVENT STREAM
         ===================================================================== */}
      {tab === "stream" && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#141c27] p-5">
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Activity className="h-4 w-4 text-[#8dd5c3]" />
                Unified Real-Time Activity Stream ({filteredStream.length})
              </h2>
              <p className="text-[11px] text-slate-400">
                Chronological feed merging live blogger &amp; visitor hits, CTA conversions, orders, enquiries, receipts,
                payroll runs, alerts, and governance audit logs.
              </p>
            </div>
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                value={streamQuery}
                onChange={(e) => setStreamQuery(e.target.value)}
                placeholder="Filter events…"
                className="w-full rounded-xl border border-white/10 bg-[#0c1119] py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#8dd5c3] focus:outline-none"
              />
            </div>
          </div>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {[
              { id: "all", label: "All Events" },
              { id: "blogger", label: "Bloggers" },
              { id: "visit", label: "Visits" },
              { id: "conversion", label: "CTAs" },
              { id: "order", label: "Orders" },
              { id: "enquiry", label: "Enquiries" },
              { id: "finance", label: "Finance" },
              { id: "payroll", label: "Payroll" },
              { id: "alert", label: "Alerts" },
              { id: "audit", label: "Audit" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStreamKind(f.id)}
                className="rounded-full px-3 py-1 text-[11px] font-medium"
                style={{
                  background: streamKind === f.id ? "rgba(141,213,195,0.18)" : "rgba(255,255,255,0.04)",
                  color: streamKind === f.id ? "#8dd5c3" : "#94a3b8",
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="divide-y divide-white/[0.06]">
            {filteredStream.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">No events match this filter yet.</div>
            ) : (
              filteredStream.map((ev) => {
                const st = streamBadge(ev.category);
                return (
                  <Link
                    key={ev.id}
                    href={ev.href}
                    className="flex flex-col justify-between gap-2 py-3 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center sm:px-2"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className="mt-0.5 shrink-0 rounded px-2 py-0.5 text-[9px] font-bold tracking-wider"
                        style={{ background: st.bg, color: st.fg }}
                      >
                        {st.label}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-white">{ev.title}</div>
                        <div className="truncate text-[11px] text-slate-400">{ev.subtitle}</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-[11px] tabular-nums text-slate-400">
                      <span className="rounded bg-white/[0.05] px-2 py-0.5 text-[10px] text-slate-300">{ev.badge}</span>
                      <span>{fmtAgo(ev.timestamp, effectiveNowMs)}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" />
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Footer note */}
      <footer className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.015] px-4 py-2.5 text-[11px] text-slate-500">
        <div className="flex items-center gap-2">
          <Shield className="h-3.5 w-3.5 text-[#8dd5c3]" />
          <span>
            Privacy-first first-party analytics (zero raw IP storage, zero third-party ad cookies). All metrics reflect real live PostgreSQL rows.
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/admin/audit-logs" className="hover:text-slate-300">Audit Trail</Link>
          <Link href="/admin/settings" className="hover:text-slate-300">Settings</Link>
          <Building2 className="h-3.5 w-3.5 text-slate-600" />
        </div>
      </footer>
    </div>
  );
}
