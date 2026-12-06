/**
 * First-party traffic attribution & automatic Blogger / Editorial / RSS Reader classifier.
 *
 * Strictly honest classification:
 * - "verified": Known blogging/publishing platforms (Substack, Medium, WordPress, Ghost, Blogger,
 *   Hashnode, Dev.to, LinkedIn Pulse, Beehiiv, etc.), explicit blogger UTM/query tags, or custom
 *   founder-registered domains in `tracked_blogger_domains`.
 * - "likely": Independent domains whose subdomain or URL path matches editorial/blog patterns
 *   (e.g., blog.example.com, example.com/blog/..., /articles/..., /newsletter/..., /review/...).
 * - "bot_reader": RSS/feed aggregators, WordPress pingbacks, and reading-list fetchers.
 * - "none": Standard search, social, AI assistant, email, direct, internal, or general bot traffic.
 */

export type TrafficChannel =
  | "blogger_editorial"
  | "rss_feed_reader"
  | "search"
  | "social"
  | "ai_assistant"
  | "email_campaign"
  | "partner_referral"
  | "direct"
  | "internal"
  | "bot_crawler";

export type BloggerConfidence = "verified" | "likely" | "bot_reader" | "none";

export type SectionGroup =
  | "public"
  | "services"
  | "resources_blog"
  | "ai_tools"
  | "conversion"
  | "auth"
  | "workspace";

export type DeviceType = "mobile" | "tablet" | "desktop" | "bot" | "unknown";

export type TrafficClassification = {
  referrerDomain: string | null;
  referrerUrl: string | null;
  trafficChannel: TrafficChannel;
  isBlogger: boolean;
  bloggerPlatform: string | null;
  bloggerSignal: string | null;
  bloggerConfidence: BloggerConfidence;
  isBot: boolean;
  botName: string | null;
  sectionGroup: SectionGroup;
  deviceType: DeviceType;
  browserFamily: string;
  osFamily: string;
};

const KNOWN_BLOG_PLATFORMS: { match: string; label: string; kind?: "rss" }[] = [
  { match: "substack.com", label: "Substack" },
  { match: "medium.com", label: "Medium" },
  { match: "wordpress.com", label: "WordPress" },
  { match: "wordpress.org", label: "WordPress" },
  { match: "wp.com", label: "WordPress" },
  { match: "blogspot.com", label: "Blogger / Blogspot" },
  { match: "blogspot.co.uk", label: "Blogger / Blogspot" },
  { match: "blogspot.co.za", label: "Blogger / Blogspot" },
  { match: "blogger.com", label: "Blogger / Blogspot" },
  { match: "ghost.io", label: "Ghost" },
  { match: "ghost.org", label: "Ghost" },
  { match: "hashnode.dev", label: "Hashnode" },
  { match: "hashnode.com", label: "Hashnode" },
  { match: "dev.to", label: "DEV Community" },
  { match: "tumblr.com", label: "Tumblr" },
  { match: "beehiiv.com", label: "Beehiiv Newsletter" },
  { match: "ck.page", label: "Kit / ConvertKit" },
  { match: "kit.com", label: "Kit / ConvertKit" },
  { match: "buttondown.email", label: "Buttondown" },
  { match: "buttondown.com", label: "Buttondown" },
  { match: "mirror.xyz", label: "Mirror.xyz" },
  { match: "paragraph.xyz", label: "Paragraph" },
  { match: "write.as", label: "Write.as" },
  { match: "bearblog.dev", label: "Bear Blog" },
  { match: "micro.blog", label: "Micro.blog" },
  { match: "telegra.ph", label: "Telegraph" },
  { match: "livejournal.com", label: "LiveJournal" },
  { match: "typepad.com", label: "Typepad" },
  { match: "wixsite.com", label: "Wix Blog" },
  { match: "squarespace.com", label: "Squarespace" },
  { match: "weebly.com", label: "Weebly Blog" },
  { match: "strikingly.com", label: "Strikingly" },
  { match: "vocal.media", label: "Vocal Media" },
  { match: "hubpages.com", label: "HubPages" },
  { match: "newsbreak.com", label: "NewsBreak" },
  { match: "quora.com", label: "Quora Spaces" },
  { match: "notion.site", label: "Notion Public Page" },
  { match: "academia.edu", label: "Academia.edu" },
  { match: "researchgate.net", label: "ResearchGate" },
  { match: "scholar.google.com", label: "Google Scholar" },
  { match: "theconversation.com", label: "The Conversation" },
  { match: "hackernoon.com", label: "HackerNoon" },
  { match: "overstack.com", label: "Editorial Blog" },
  { match: "techzim.co.zw", label: "TechZim" },
  { match: "263chat.com", label: "263Chat" },
  { match: "pindula.co.zw", label: "Pindula" },
  { match: "newsday.co.zw", label: "NewsDay ZW" },
  { match: "herald.co.zw", label: "The Herald ZW" },
  { match: "chronicle.co.zw", label: "Chronicle ZW" },
  { match: "zimlive.com", label: "ZimLive" },
  { match: "feedly.com", label: "Feedly RSS", kind: "rss" },
  { match: "inoreader.com", label: "Inoreader RSS", kind: "rss" },
  { match: "newsblur.com", label: "NewsBlur RSS", kind: "rss" },
  { match: "theoldreader.com", label: "The Old Reader", kind: "rss" },
  { match: "feedspot.com", label: "Feedspot", kind: "rss" },
  { match: "bloglovin.com", label: "Bloglovin'", kind: "rss" },
  { match: "flipboard.com", label: "Flipboard", kind: "rss" },
  { match: "getpocket.com", label: "Pocket Reader", kind: "rss" },
  { match: "pocket.com", label: "Pocket Reader", kind: "rss" },
  { match: "raindrop.io", label: "Raindrop.io", kind: "rss" },
  { match: "readwise.io", label: "Readwise Reader", kind: "rss" },
  { match: "instapaper.com", label: "Instapaper", kind: "rss" },
  { match: "alltop.com", label: "Alltop Blogs", kind: "rss" },
];

const AI_ASSISTANTS: { match: string; label: string }[] = [
  { match: "chatgpt.com", label: "ChatGPT" },
  { match: "chat.openai.com", label: "ChatGPT" },
  { match: "perplexity.ai", label: "Perplexity" },
  { match: "claude.ai", label: "Claude" },
  { match: "gemini.google.com", label: "Gemini" },
  { match: "copilot.microsoft.com", label: "Microsoft Copilot" },
  { match: "you.com", label: "You.com" },
  { match: "phind.com", label: "Phind" },
  { match: "arena.ai", label: "Arena.ai" },
  { match: "lmarena.ai", label: "LMArena" },
  { match: "poe.com", label: "Poe" },
  { match: "deepseek.com", label: "DeepSeek" },
];

const SEARCH_ENGINES: { match: string; label: string }[] = [
  { match: "google.", label: "Google" },
  { match: "bing.com", label: "Bing" },
  { match: "duckduckgo.com", label: "DuckDuckGo" },
  { match: "search.yahoo.com", label: "Yahoo" },
  { match: "yahoo.com", label: "Yahoo" },
  { match: "search.brave.com", label: "Brave Search" },
  { match: "ecosia.org", label: "Ecosia" },
  { match: "yandex.", label: "Yandex" },
  { match: "baidu.com", label: "Baidu" },
  { match: "startpage.com", label: "Startpage" },
  { match: "qwant.com", label: "Qwant" },
];

const SOCIAL_NETWORKS: { match: string; label: string }[] = [
  { match: "facebook.com", label: "Facebook" },
  { match: "fb.com", label: "Facebook" },
  { match: "m.facebook.com", label: "Facebook" },
  { match: "l.facebook.com", label: "Facebook" },
  { match: "instagram.com", label: "Instagram" },
  { match: "l.instagram.com", label: "Instagram" },
  { match: "whatsapp.com", label: "WhatsApp" },
  { match: "wa.me", label: "WhatsApp" },
  { match: "l.wl.co", label: "WhatsApp" },
  { match: "t.co", label: "X / Twitter" },
  { match: "x.com", label: "X / Twitter" },
  { match: "twitter.com", label: "X / Twitter" },
  { match: "linkedin.com", label: "LinkedIn" },
  { match: "lnkd.in", label: "LinkedIn" },
  { match: "tiktok.com", label: "TikTok" },
  { match: "youtube.com", label: "YouTube" },
  { match: "youtu.be", label: "YouTube" },
  { match: "reddit.com", label: "Reddit" },
  { match: "old.reddit.com", label: "Reddit" },
  { match: "pinterest.com", label: "Pinterest" },
  { match: "t.me", label: "Telegram" },
  { match: "telegram.org", label: "Telegram" },
  { match: "threads.net", label: "Threads" },
  { match: "bsky.app", label: "Bluesky" },
  { match: "snapchat.com", label: "Snapchat" },
];

const EMAIL_WEBMAIL_DOMAINS = [
  "mail.google.com",
  "outlook.live.com",
  "outlook.office.com",
  "mail.yahoo.com",
  "mail.proton.me",
  "mail.zoho.com",
];

const RSS_UA_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /feedly/i, label: "Feedly RSS" },
  { re: /feedspot/i, label: "Feedspot" },
  { re: /inoreader/i, label: "Inoreader RSS" },
  { re: /newsblur/i, label: "NewsBlur RSS" },
  { re: /wordpress\//i, label: "WordPress Pingback / Reader" },
  { re: /substack/i, label: "Substack Fetcher" },
  { re: /mediumbot/i, label: "Medium Fetcher" },
  { re: /bloglovin/i, label: "Bloglovin' Reader" },
  { re: /flipboard/i, label: "Flipboard Proxy" },
  { re: /pocketparser|getpocket/i, label: "Pocket Parser" },
  { re: /instapaper/i, label: "Instapaper" },
  { re: /readwise/i, label: "Readwise Reader" },
  { re: /netnewswire|reeder|miniflux|freshrss|tiny tiny rss|tt-rss/i, label: "RSS Feed Reader" },
  { re: /ghost\//i, label: "Ghost Fetcher" },
];

const GENERAL_BOT_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /gptbot/i, label: "GPTBot (OpenAI)" },
  { re: /oai-searchbot/i, label: "OAI-SearchBot" },
  { re: /chatgpt-user/i, label: "ChatGPT-User" },
  { re: /claudebot|anthropic-ai|claude-web/i, label: "ClaudeBot (Anthropic)" },
  { re: /perplexitybot/i, label: "PerplexityBot" },
  { re: /google-extended/i, label: "Google-Extended" },
  { re: /googlebot|adsbot-google/i, label: "Googlebot" },
  { re: /bingbot|msnbot/i, label: "Bingbot" },
  { re: /applebot/i, label: "Applebot" },
  { re: /duckduckbot/i, label: "DuckDuckBot" },
  { re: /yandexbot/i, label: "YandexBot" },
  { re: /baiduspider/i, label: "Baiduspider" },
  { re: /ahrefsbot/i, label: "AhrefsBot" },
  { re: /semrushbot/i, label: "SemrushBot" },
  { re: /mj12bot/i, label: "MajesticBot" },
  { re: /facebookexternalhit|meta-externalagent/i, label: "Meta Link Preview" },
  { re: /twitterbot/i, label: "X / Twitterbot" },
  { re: /linkedinbot/i, label: "LinkedInBot" },
  { re: /whatsapp\//i, label: "WhatsApp Link Preview" },
  { re: /slackbot/i, label: "Slackbot" },
  { re: /discordbot/i, label: "Discordbot" },
  { re: /telegrambot/i, label: "TelegramBot" },
  { re: /lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot/i, label: "Monitoring / Audit Bot" },
  { re: /headlesschrome|phantomjs|puppeteer|playwright/i, label: "Headless Browser" },
  { re: /curl\/|wget\/|python-requests|python-urllib|axios\/|go-http-client|node-fetch|scrapy/i, label: "Automated HTTP Client" },
  { re: /\b(bot|crawler|spider|slurp|scraper)\b/i, label: "Web Crawler" },
];

const BLOG_UTM_MEDIUMS = new Set([
  "blog",
  "blogger",
  "bloggers",
  "editorial",
  "guest_post",
  "guest-post",
  "guestpost",
  "newsletter",
  "press",
  "pr",
  "article",
  "review",
  "creator",
  "rss",
  "syndication",
  "journal",
  "column",
  "sponsored_post",
  "campus_media",
]);

const BLOG_SUBDOMAIN_RE =
  /^(blog|blogs|news|journal|magazine|mag|editorial|press|media|notes|stories|story|insights|digest|newsletter|letters|writer|writers|author|campus|bulletin|gazette|chronicle|review|reviews|post|posts)\./i;

const BLOG_DOMAIN_KEYWORD_RE =
  /(^|[.-])(blog|blogs|blogger|substack|journal|gazette|magazine|editorial|newsroom|newsletter|diaries|writes|press|campusnews|studentnews)([.-]|$)/i;

const BLOG_PATH_RE =
  /\/(blog|blogs|article|articles|post|posts|story|stories|journal|journals|editorial|review|reviews|newsletter|newsletters|press|news|guide|guides|insights|opinion|essay|essays|column|campus|p|pulse|@[^/]+)(\/|$)/i;

function domainMatches(host: string, pattern: string): boolean {
  const h = host.toLowerCase().replace(/^www\./, "");
  const p = pattern.toLowerCase();
  if (p.endsWith(".")) {
    return h.startsWith(p) || h.includes("." + p);
  }
  return h === p || h.endsWith("." + p);
}

export function classifySectionGroup(path: string): SectionGroup {
  const p = (path || "/").toLowerCase();
  if (
    p.startsWith("/admin") ||
    p.startsWith("/finance") ||
    p.startsWith("/manage") ||
    p.startsWith("/dashboard") ||
    p.startsWith("/tutor") ||
    p.startsWith("/reviewer") ||
    p.startsWith("/design-preview")
  ) {
    return "workspace";
  }
  if (
    p === "/login" ||
    p === "/register" ||
    p === "/founder-login" ||
    p === "/forgot-password" ||
    p === "/reset-password" ||
    p.startsWith("/auth")
  ) {
    return "auth";
  }
  if (p.startsWith("/resources")) return "resources_blog";
  if (p.startsWith("/services")) return "services";
  if (p.startsWith("/ai") || p.startsWith("/plagiarism-checker")) return "ai_tools";
  if (p.startsWith("/contact") || p.startsWith("/payments") || p.startsWith("/download")) {
    return "conversion";
  }
  return "public";
}

export function parseUserAgent(uaRaw: string | null | undefined): {
  deviceType: DeviceType;
  browserFamily: string;
  osFamily: string;
  rssLabel: string | null;
  botLabel: string | null;
} {
  const ua = String(uaRaw || "").trim();
  if (!ua) {
    return { deviceType: "unknown", browserFamily: "Unknown", osFamily: "Unknown", rssLabel: null, botLabel: null };
  }

  for (const r of RSS_UA_PATTERNS) {
    if (r.re.test(ua)) {
      return { deviceType: "bot", browserFamily: r.label, osFamily: "Feed Reader", rssLabel: r.label, botLabel: r.label };
    }
  }
  for (const b of GENERAL_BOT_PATTERNS) {
    if (b.re.test(ua)) {
      return { deviceType: "bot", browserFamily: b.label, osFamily: "Bot", rssLabel: null, botLabel: b.label };
    }
  }

  let deviceType: DeviceType = "desktop";
  if (/ipad|tablet|playbook|silk|kindle|(android(?!.*mobile))/i.test(ua)) {
    deviceType = "tablet";
  } else if (/iphone|ipod|android.*mobile|windows phone|blackberry|opera mini|mobile/i.test(ua)) {
    deviceType = "mobile";
  }

  let osFamily = "Other";
  if (/windows nt/i.test(ua)) osFamily = "Windows";
  else if (/iphone|ipad|ipod/i.test(ua)) osFamily = "iOS";
  else if (/android/i.test(ua)) osFamily = "Android";
  else if (/mac os x|macintosh/i.test(ua)) osFamily = "macOS";
  else if (/cros/i.test(ua)) osFamily = "ChromeOS";
  else if (/linux/i.test(ua)) osFamily = "Linux";

  let browserFamily = "Other";
  if (/fban|fbav|instagram|micromessenger|line\/|tiktok/i.test(ua)) browserFamily = "In-App Browser";
  else if (/edg\//i.test(ua)) browserFamily = "Edge";
  else if (/opr\/|opera/i.test(ua)) browserFamily = "Opera";
  else if (/samsungbrowser/i.test(ua)) browserFamily = "Samsung Internet";
  else if (/firefox|fxios/i.test(ua)) browserFamily = "Firefox";
  else if (/chrome|crios/i.test(ua) && !/edg\//i.test(ua)) browserFamily = "Chrome";
  else if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) browserFamily = "Safari";

  return { deviceType, browserFamily, osFamily, rssLabel: null, botLabel: null };
}

export function sanitizeReferrer(raw: string | null | undefined): {
  url: string | null;
  domain: string | null;
  pathname: string;
} {
  const s = String(raw || "").trim();
  if (!s) return { url: null, domain: null, pathname: "" };
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { url: null, domain: null, pathname: "" };
    }
    const domain = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const cleanUrl = `${parsed.origin}${parsed.pathname}`.slice(0, 500);
    return { url: cleanUrl, domain, pathname: parsed.pathname || "/" };
  } catch {
    return { url: null, domain: null, pathname: "" };
  }
}

export function resolveCountryName(code: string | null | undefined): string | null {
  const c = String(code || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return null;
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "region" });
    return dn.of(c) || c;
  } catch {
    const fallback: Record<string, string> = {
      ZW: "Zimbabwe",
      ZA: "South Africa",
      BW: "Botswana",
      ZM: "Zambia",
      MZ: "Mozambique",
      MW: "Malawi",
      NA: "Namibia",
      KE: "Kenya",
      NG: "Nigeria",
      GH: "Ghana",
      GB: "United Kingdom",
      US: "United States",
      CA: "Canada",
      AU: "Australia",
      NZ: "New Zealand",
      IE: "Ireland",
      DE: "Germany",
      FR: "France",
      NL: "Netherlands",
      AE: "United Arab Emirates",
      IN: "India",
      CN: "China",
      SG: "Singapore",
    };
    return fallback[c] || c;
  }
}

function titleCase(s: string): string {
  return s
    .replace(/[_-]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
}

export function classifyTraffic(input: {
  path: string;
  host?: string | null;
  referrer?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  refParam?: string | null;
  bloggerParam?: string | null;
  userAgent?: string | null;
}): TrafficClassification {
  const sectionGroup = classifySectionGroup(input.path);
  const ua = parseUserAgent(input.userAgent);
  const ref = sanitizeReferrer(input.referrer);
  const selfHost = String(input.host || "").toLowerCase().replace(/^www\./, "").split(":")[0];

  const utmSource = String(input.utmSource || "").trim().toLowerCase();
  const utmMedium = String(input.utmMedium || "").trim().toLowerCase();
  const refParam = String(input.refParam || "").trim().toLowerCase();
  const bloggerParam = String(input.bloggerParam || "").trim();

  // 1. RSS / Blog reader bots & fetchers (kept distinct from human visitors but flagged as bot_reader)
  if (ua.rssLabel) {
    return {
      referrerDomain: ref.domain,
      referrerUrl: ref.url,
      trafficChannel: "rss_feed_reader",
      isBlogger: true,
      bloggerPlatform: ua.rssLabel,
      bloggerSignal: `ua:${ua.rssLabel.toLowerCase().replace(/\s+/g, "_")}`,
      bloggerConfidence: "bot_reader",
      isBot: true,
      botName: ua.rssLabel,
      sectionGroup,
      deviceType: "bot",
      browserFamily: ua.browserFamily,
      osFamily: ua.osFamily,
    };
  }

  // 2. General search / AI / preview / monitoring bots
  if (ua.botLabel) {
    return {
      referrerDomain: ref.domain,
      referrerUrl: ref.url,
      trafficChannel: "bot_crawler",
      isBlogger: false,
      bloggerPlatform: null,
      bloggerSignal: null,
      bloggerConfidence: "none",
      isBot: true,
      botName: ua.botLabel,
      sectionGroup,
      deviceType: "bot",
      browserFamily: ua.browserFamily,
      osFamily: ua.osFamily,
    };
  }

  // 3. Explicit blogger query tag (?blogger=handle or ?ref=blogger or ?via=blog)
  if (bloggerParam) {
    return {
      referrerDomain: ref.domain,
      referrerUrl: ref.url,
      trafficChannel: "blogger_editorial",
      isBlogger: true,
      bloggerPlatform: titleCase(bloggerParam.slice(0, 60)),
      bloggerSignal: `query:blogger=${bloggerParam.slice(0, 60)}`,
      bloggerConfidence: "verified",
      isBot: false,
      botName: null,
      sectionGroup,
      deviceType: ua.deviceType,
      browserFamily: ua.browserFamily,
      osFamily: ua.osFamily,
    };
  }

  if (refParam && /^(blog|blogger|editorial|guest|press|newsletter|writer|journal|rss)/.test(refParam)) {
    return {
      referrerDomain: ref.domain,
      referrerUrl: ref.url,
      trafficChannel: "blogger_editorial",
      isBlogger: true,
      bloggerPlatform: ref.domain || titleCase(refParam),
      bloggerSignal: `query:ref=${refParam.slice(0, 60)}`,
      bloggerConfidence: "verified",
      isBot: false,
      botName: null,
      sectionGroup,
      deviceType: ua.deviceType,
      browserFamily: ua.browserFamily,
      osFamily: ua.osFamily,
    };
  }

  // 4. Explicit UTM blogger/editorial tags (e.g., Founder-issued tracking links)
  if (utmMedium && BLOG_UTM_MEDIUMS.has(utmMedium)) {
    const isRss = utmMedium === "rss";
    const label = utmSource ? titleCase(utmSource) : ref.domain || "Tagged Blogger / Editorial";
    return {
      referrerDomain: ref.domain,
      referrerUrl: ref.url,
      trafficChannel: isRss ? "rss_feed_reader" : "blogger_editorial",
      isBlogger: true,
      bloggerPlatform: label,
      bloggerSignal: `utm_medium:${utmMedium}${utmSource ? ` (${utmSource})` : ""}`,
      bloggerConfidence: "verified",
      isBot: false,
      botName: null,
      sectionGroup,
      deviceType: ua.deviceType,
      browserFamily: ua.browserFamily,
      osFamily: ua.osFamily,
    };
  }

  if (
    utmSource &&
    /(substack|medium|wordpress|blogger|blogspot|ghost|hashnode|devto|beehiiv|feedly|blog|editorial|press|journal|newsletter|campusmedia)/i.test(
      utmSource,
    )
  ) {
    return {
      referrerDomain: ref.domain,
      referrerUrl: ref.url,
      trafficChannel: /feedly|rss/i.test(utmSource) ? "rss_feed_reader" : "blogger_editorial",
      isBlogger: true,
      bloggerPlatform: titleCase(utmSource),
      bloggerSignal: `utm_source:${utmSource}`,
      bloggerConfidence: "verified",
      isBot: false,
      botName: null,
      sectionGroup,
      deviceType: ua.deviceType,
      browserFamily: ua.browserFamily,
      osFamily: ua.osFamily,
    };
  }

  // 5. Referrer-based detection
  if (ref.domain) {
    // Internal same-site navigation
    if (
      selfHost &&
      (ref.domain === selfHost ||
        ref.domain === "localhost" ||
        ref.domain === "127.0.0.1" ||
        (ref.domain.startsWith("academic-support-platform") && ref.domain.endsWith(".vercel.app") && selfHost.startsWith("academic-support-platform")))
    ) {
      return {
        referrerDomain: ref.domain,
        referrerUrl: ref.url,
        trafficChannel: "internal",
        isBlogger: false,
        bloggerPlatform: null,
        bloggerSignal: null,
        bloggerConfidence: "none",
        isBot: false,
        botName: null,
        sectionGroup,
        deviceType: ua.deviceType,
        browserFamily: ua.browserFamily,
        osFamily: ua.osFamily,
      };
    }

    // LinkedIn Pulse editorial articles (verified blog)
    if (domainMatches(ref.domain, "linkedin.com") && /^\/pulse\//i.test(ref.pathname)) {
      return {
        referrerDomain: ref.domain,
        referrerUrl: ref.url,
        trafficChannel: "blogger_editorial",
        isBlogger: true,
        bloggerPlatform: "LinkedIn Pulse",
        bloggerSignal: "referrer:linkedin.com/pulse/",
        bloggerConfidence: "verified",
        isBot: false,
        botName: null,
        sectionGroup,
        deviceType: ua.deviceType,
        browserFamily: ua.browserFamily,
        osFamily: ua.osFamily,
      };
    }

    // Known blogging / editorial / RSS platforms (verified)
    for (const bp of KNOWN_BLOG_PLATFORMS) {
      if (domainMatches(ref.domain, bp.match)) {
        return {
          referrerDomain: ref.domain,
          referrerUrl: ref.url,
          trafficChannel: bp.kind === "rss" ? "rss_feed_reader" : "blogger_editorial",
          isBlogger: true,
          bloggerPlatform: bp.label,
          bloggerSignal: `referrer:${ref.domain}`,
          bloggerConfidence: "verified",
          isBot: false,
          botName: null,
          sectionGroup,
          deviceType: ua.deviceType,
          browserFamily: ua.browserFamily,
          osFamily: ua.osFamily,
        };
      }
    }

    // AI Assistants
    for (const ai of AI_ASSISTANTS) {
      if (domainMatches(ref.domain, ai.match)) {
        return {
          referrerDomain: ref.domain,
          referrerUrl: ref.url,
          trafficChannel: "ai_assistant",
          isBlogger: false,
          bloggerPlatform: null,
          bloggerSignal: null,
          bloggerConfidence: "none",
          isBot: false,
          botName: null,
          sectionGroup,
          deviceType: ua.deviceType,
          browserFamily: ua.browserFamily,
          osFamily: ua.osFamily,
        };
      }
    }

    // Email webmail
    if (EMAIL_WEBMAIL_DOMAINS.some((d) => domainMatches(ref.domain!, d))) {
      return {
        referrerDomain: ref.domain,
        referrerUrl: ref.url,
        trafficChannel: "email_campaign",
        isBlogger: false,
        bloggerPlatform: null,
        bloggerSignal: null,
        bloggerConfidence: "none",
        isBot: false,
        botName: null,
        sectionGroup,
        deviceType: ua.deviceType,
        browserFamily: ua.browserFamily,
        osFamily: ua.osFamily,
      };
    }

    // Search engines
    for (const se of SEARCH_ENGINES) {
      if (domainMatches(ref.domain, se.match)) {
        return {
          referrerDomain: ref.domain,
          referrerUrl: ref.url,
          trafficChannel: "search",
          isBlogger: false,
          bloggerPlatform: null,
          bloggerSignal: null,
          bloggerConfidence: "none",
          isBot: false,
          botName: null,
          sectionGroup,
          deviceType: ua.deviceType,
          browserFamily: ua.browserFamily,
          osFamily: ua.osFamily,
        };
      }
    }

    // Social networks
    for (const sn of SOCIAL_NETWORKS) {
      if (domainMatches(ref.domain, sn.match)) {
        return {
          referrerDomain: ref.domain,
          referrerUrl: ref.url,
          trafficChannel: "social",
          isBlogger: false,
          bloggerPlatform: null,
          bloggerSignal: null,
          bloggerConfidence: "none",
          isBot: false,
          botName: null,
          sectionGroup,
          deviceType: ua.deviceType,
          browserFamily: ua.browserFamily,
          osFamily: ua.osFamily,
        };
      }
    }

    // Heuristic: Independent blog subdomains / domain keywords / editorial URL paths ("likely")
    if (BLOG_SUBDOMAIN_RE.test(ref.domain)) {
      return {
        referrerDomain: ref.domain,
        referrerUrl: ref.url,
        trafficChannel: "blogger_editorial",
        isBlogger: true,
        bloggerPlatform: `Independent Blog (${ref.domain})`,
        bloggerSignal: `subdomain:${ref.domain}`,
        bloggerConfidence: "likely",
        isBot: false,
        botName: null,
        sectionGroup,
        deviceType: ua.deviceType,
        browserFamily: ua.browserFamily,
        osFamily: ua.osFamily,
      };
    }
    if (BLOG_DOMAIN_KEYWORD_RE.test(ref.domain)) {
      return {
        referrerDomain: ref.domain,
        referrerUrl: ref.url,
        trafficChannel: "blogger_editorial",
        isBlogger: true,
        bloggerPlatform: `Independent Blog (${ref.domain})`,
        bloggerSignal: `domain_keyword:${ref.domain}`,
        bloggerConfidence: "likely",
        isBot: false,
        botName: null,
        sectionGroup,
        deviceType: ua.deviceType,
        browserFamily: ua.browserFamily,
        osFamily: ua.osFamily,
      };
    }
    if (BLOG_PATH_RE.test(ref.pathname)) {
      return {
        referrerDomain: ref.domain,
        referrerUrl: ref.url,
        trafficChannel: "blogger_editorial",
        isBlogger: true,
        bloggerPlatform: `Editorial Article (${ref.domain})`,
        bloggerSignal: `path_pattern:${ref.domain}${ref.pathname.slice(0, 60)}`,
        bloggerConfidence: "likely",
        isBot: false,
        botName: null,
        sectionGroup,
        deviceType: ua.deviceType,
        browserFamily: ua.browserFamily,
        osFamily: ua.osFamily,
      };
    }

    // Generic external referral
    return {
      referrerDomain: ref.domain,
      referrerUrl: ref.url,
      trafficChannel: "partner_referral",
      isBlogger: false,
      bloggerPlatform: null,
      bloggerSignal: null,
      bloggerConfidence: "none",
      isBot: false,
      botName: null,
      sectionGroup,
      deviceType: ua.deviceType,
      browserFamily: ua.browserFamily,
      osFamily: ua.osFamily,
    };
  }

  // 6. Non-blogger UTM fallback
  if (utmMedium === "email" || utmSource === "email") {
    return {
      referrerDomain: null,
      referrerUrl: null,
      trafficChannel: "email_campaign",
      isBlogger: false,
      bloggerPlatform: null,
      bloggerSignal: null,
      bloggerConfidence: "none",
      isBot: false,
      botName: null,
      sectionGroup,
      deviceType: ua.deviceType,
      browserFamily: ua.browserFamily,
      osFamily: ua.osFamily,
    };
  }
  if (utmMedium === "social" || /^(whatsapp|facebook|instagram|tiktok|twitter|linkedin|youtube|reddit|x)$/.test(utmSource)) {
    return {
      referrerDomain: null,
      referrerUrl: null,
      trafficChannel: "social",
      isBlogger: false,
      bloggerPlatform: null,
      bloggerSignal: null,
      bloggerConfidence: "none",
      isBot: false,
      botName: null,
      sectionGroup,
      deviceType: ua.deviceType,
      browserFamily: ua.browserFamily,
      osFamily: ua.osFamily,
    };
  }
  if (utmMedium === "cpc" || utmMedium === "organic" || utmMedium === "search" || /^(google|bing|duckduckgo)$/.test(utmSource)) {
    return {
      referrerDomain: null,
      referrerUrl: null,
      trafficChannel: "search",
      isBlogger: false,
      bloggerPlatform: null,
      bloggerSignal: null,
      bloggerConfidence: "none",
      isBot: false,
      botName: null,
      sectionGroup,
      deviceType: ua.deviceType,
      browserFamily: ua.browserFamily,
      osFamily: ua.osFamily,
    };
  }
  if (utmSource || utmMedium) {
    return {
      referrerDomain: null,
      referrerUrl: null,
      trafficChannel: "partner_referral",
      isBlogger: false,
      bloggerPlatform: null,
      bloggerSignal: null,
      bloggerConfidence: "none",
      isBot: false,
      botName: null,
      sectionGroup,
      deviceType: ua.deviceType,
      browserFamily: ua.browserFamily,
      osFamily: ua.osFamily,
    };
  }

  // 7. Direct traffic
  return {
    referrerDomain: null,
    referrerUrl: null,
    trafficChannel: "direct",
    isBlogger: false,
    bloggerPlatform: null,
    bloggerSignal: null,
    bloggerConfidence: "none",
    isBot: false,
    botName: null,
    sectionGroup,
    deviceType: ua.deviceType,
    browserFamily: ua.browserFamily,
    osFamily: ua.osFamily,
  };
}

export const CHANNEL_META: Record<
  TrafficChannel,
  { label: string; short: string; color: string; description: string }
> = {
  blogger_editorial: {
    label: "Bloggers & Editorial",
    short: "Bloggers",
    color: "#7ea8f8",
    description: "Known blogging platforms, editorial links, partner domains, & tagged blogger UTMs",
  },
  rss_feed_reader: {
    label: "RSS & Feed Readers",
    short: "RSS",
    color: "#c09cf5",
    description: "Feedly, Inoreader, Substack/WordPress readers, Pocket, Flipboard & RSS aggregators",
  },
  search: {
    label: "Search Engines",
    short: "Search",
    color: "#8dd5c3",
    description: "Google, Bing, DuckDuckGo, Brave, Yahoo & organic search queries",
  },
  social: {
    label: "Social & Messaging",
    short: "Social",
    color: "#d5bb83",
    description: "WhatsApp, LinkedIn, Facebook, Instagram, X, TikTok, YouTube & Reddit",
  },
  ai_assistant: {
    label: "AI Assistants",
    short: "AI",
    color: "#57d1e8",
    description: "ChatGPT, Perplexity, Claude, Gemini, Copilot & AI search referrals",
  },
  email_campaign: {
    label: "Email & Newsletters",
    short: "Email",
    color: "#f2b880",
    description: "Webmail clients and tagged email campaigns",
  },
  partner_referral: {
    label: "Other Referrals",
    short: "Referrals",
    color: "#99c4a1",
    description: "External websites and partner links",
  },
  direct: {
    label: "Direct / Unattributed",
    short: "Direct",
    color: "#8fa2b7",
    description: "Typed URLs, bookmarks, mobile apps, or privacy browsers hiding HTTP referrers",
  },
  internal: {
    label: "Internal Navigation",
    short: "Internal",
    color: "#5e7083",
    description: "Page-to-page navigation inside the platform",
  },
  bot_crawler: {
    label: "Bots & AI Crawlers",
    short: "Bots",
    color: "#f1a6a6",
    description: "Search indexers, AI crawlers, link previewers & automated checks (excluded from humans)",
  },
};
