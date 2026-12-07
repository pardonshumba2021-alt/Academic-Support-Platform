import {
  buildFounderContacts,
  buildPaymentChannels,
  founderSocialEntries,
  safeHttpUrl,
  uniqueEmails,
  whatsappHrefFor,
  type FounderContact,
} from "@/lib/documents/brand";

export type AssistantAction = {
  label: string;
  href: string;
  external?: boolean;
  tone?: "primary" | "whatsapp" | "neutral";
};

export type AssistantResponse = {
  reply: string;
  actions: AssistantAction[];
  suggestions: string[];
  topics?: string[];
};

export type AssistantHistoryTurn = {
  role: "user" | "assistant";
  text: string;
};

export type AssistantService = {
  id: string;
  slug: string;
  title: string;
  category?: string | null;
  description?: string | null;
  learning_purpose?: string | null;
  inclusions?: string | null;
  exclusions?: string | null;
  format?: string | null;
  turnaround_placeholder?: string | null;
  price_placeholder?: string | null;
  price_label?: string | null;
};

export type AssistantFaq = {
  question: string;
  answer: string;
  category?: string | null;
};

export type AssistantTestimonial = {
  name: string;
  role?: string | null;
  service?: string | null;
  quote: string;
  rating?: number | null;
};

export type AssistantResource = {
  slug: string;
  title: string;
  excerpt?: string | null;
  body?: string | null;
  published_at?: string | null;
};

export type AssistantPolicy = {
  type: string;
  title: string;
  version?: string | null;
  content?: string | null;
  effective_date?: string | null;
};

export type AssistantContext = {
  business: Record<string, any>;
  homepage: Record<string, any>;
  service_page: Record<string, any>;
  founders: Record<string, any>;
  commercial: Record<string, any>;
  payments: Record<string, any>;
  app_downloads?: Record<string, any>;
  social?: Record<string, string>;
  services: AssistantService[];
  faqs: AssistantFaq[];
  testimonialCount: number;
  testimonials?: AssistantTestimonial[];
  resources?: AssistantResource[];
  policies?: AssistantPolicy[];
};

export type KnowledgeSummary = {
  services: number;
  faqs: number;
  resources: number;
  testimonials: number;
  policies: number;
  founders: number;
  foundersWithBio: number;
  founderLinks: number;
  founderVideos: number;
  paymentChannels: number;
  publishedAccountNumbers: number;
  currencies: string[];
  appStoreLinks: number;
};

type SectionDraft = {
  id: string;
  heading: string;
  body: string;
  actions: AssistantAction[];
  suggestions: string[];
  priority: number;
};

const STOP_WORDS = new Set([
  "a", "about", "after", "all", "also", "am", "an", "and", "any", "are", "as", "at",
  "be", "been", "before", "but", "by", "can", "could", "did", "do", "does", "for",
  "from", "get", "give", "got", "has", "have", "help", "here", "hi", "how", "i",
  "if", "in", "info", "information", "into", "is", "it", "its", "just", "know",
  "like", "me", "more", "my", "need", "of", "on", "one", "or", "our", "out",
  "please", "really", "say", "see", "should", "show", "so", "some", "tell", "than",
  "that", "the", "their", "them", "then", "there", "these", "they", "this", "to",
  "too", "us", "very", "want", "was", "we", "were", "what", "when", "where",
  "which", "who", "whom", "why", "will", "with", "would", "you", "your",
]);

const KEEP_EXACT_TOKENS = new Set([
  "spss", "posb", "zig", "zwg", "zwl", "usd", "zar", "eur", "gbp", "apa", "mla",
  "sql", "ios", "apk", "pwa", "faq", "faqs", "pdf", "csv", "ics", "mac", "macos",
  "app", "wcag", "asp", "ai", "zip", "pop", "otp", "pin", "xlsx", "docx", "pptx",
  "tatmaq", "harare", "mandara", "beeston", "ecocash", "innbucks", "onemoney",
  "stata", "python", "excel", "harvard", "chicago", "ieee", "vancouver", "zimsec",
]);

const INTERNAL_MARKER_RE = /\[(?:PLACEHOLDER|CONFIRM)[^\]]*\]/gi;

function hasInternalMarker(raw: unknown): boolean {
  const s = String(raw || "");
  return /\[(?:PLACEHOLDER|CONFIRM)/i.test(s);
}

function stripInternalMarkers(raw: unknown): string {
  return String(raw || "")
    .replace(INTERNAL_MARKER_RE, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;!?])/g, "$1")
    .trim();
}

function cleanPublicField(raw: unknown, fallback = ""): string {
  const s = String(raw || "").trim();
  if (!s) return fallback;
  if (/\[PLACEHOLDER\s*[—-]/i.test(s)) return fallback;
  return stripInternalMarkers(s) || fallback;
}

function stem(token: string): string {
  const w = token.toLowerCase();
  if (w.length <= 3 || KEEP_EXACT_TOKENS.has(w)) return w;
  if (w.endsWith("ies") && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith("ations") && w.length > 7) return w.slice(0, -5);
  if (w.endsWith("ation") && w.length > 6) return w.slice(0, -4);
  if (w.endsWith("ments") && w.length > 6) return w.slice(0, -5);
  if (w.endsWith("ment") && w.length > 5) return w.slice(0, -4);
  if (w.endsWith("ings") && w.length > 6) return w.slice(0, -4);
  if (w.endsWith("ing") && w.length > 5) return w.slice(0, -3);
  if (w.endsWith("ers") && w.length > 5) return w.slice(0, -3);
  if (w.endsWith("ed") && w.length > 4) return w.slice(0, -2);
  if (w.endsWith("es") && w.length > 4 && !w.endsWith("ses")) return w.slice(0, -2);
  if (w.endsWith("s") && w.length > 3 && !w.endsWith("ss") && !w.endsWith("us")) {
    return w.slice(0, -1);
  }
  return w;
}

function tokenize(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s/+-]+/g, " ")
    .replace(/\//g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function uniqueStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const k = item.trim().toLowerCase();
    if (k && !seen.has(k)) {
      seen.add(k);
      out.push(item.trim());
    }
  }
  return out;
}

function hasAny(text: string, patterns: (string | RegExp)[]): boolean {
  return patterns.some((p) => (typeof p === "string" ? text.includes(p) : p.test(text)));
}

function deduplicateServices(services: AssistantService[] = []): AssistantService[] {
  const out: AssistantService[] = [];
  const seen = new Set<string>();
  for (const s of services) {
    const k = String(s.title || "")
      .trim()
      .toLowerCase()
      .replace(/instructions\b/, "instruction");
    if (k && !seen.has(k)) {
      seen.add(k);
      out.push(s);
    }
  }
  return out;
}

function scoreTextMatch(
  tokens: string[],
  stems: string[],
  rawLower: string,
  target: string,
  baseWeight = 1,
): number {
  if (!target || tokens.length === 0) return 0;
  const targetLower = target.toLowerCase();
  const targetWords = targetLower
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const targetStemSet = new Set(targetWords.map(stem));
  const targetWordSet = new Set(targetWords);

  let score = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const st = stems[i];
    if (targetWordSet.has(t)) {
      score += 2 * baseWeight;
    } else if (st.length >= 3 && targetStemSet.has(st)) {
      score += 1.5 * baseWeight;
    } else if (t.length >= 4 && targetLower.includes(t)) {
      score += 1 * baseWeight;
    }
  }
  // Phrase bonus for 2+ word consecutive query overlap
  if (tokens.length >= 2) {
    for (let i = 0; i < tokens.length - 1; i++) {
      const bigram = `${tokens[i]} ${tokens[i + 1]}`;
      if (targetLower.includes(bigram)) score += 2.5 * baseWeight;
    }
  }
  if (rawLower.length >= 5 && targetLower.includes(rawLower)) {
    score += 4 * baseWeight;
  }
  return score;
}

function extractRelevantExcerpt(text: string, tokens: string[], stems: string[], maxLen = 420): string {
  const clean = String(text || "").trim();
  if (!clean) return "";
  if (clean.length <= maxLen) return clean;

  const sentences = clean
    .replace(/\r\n/g, "\n")
    .split(/(?<=[.!?])\s+|\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) {
    return `${clean.slice(0, maxLen).trim()}…`;
  }

  const ranked = sentences
    .map((sentence, idx) => ({
      sentence,
      idx,
      score: scoreTextMatch(tokens, stems, "", sentence, 1),
    }))
    .sort((a, b) => b.score - a.score || a.idx - b.idx);

  if (ranked[0].score <= 0) {
    return `${clean.slice(0, maxLen).trim()}…`;
  }

  const chosen: { sentence: string; idx: number }[] = [];
  let len = 0;
  for (const r of ranked) {
    if (r.score <= 0 && chosen.length >= 1) break;
    if (len + r.sentence.length + 1 > maxLen && chosen.length >= 1) continue;
    chosen.push({ sentence: r.sentence, idx: r.idx });
    len += r.sentence.length + 1;
    if (len >= maxLen * 0.85) break;
  }
  chosen.sort((a, b) => a.idx - b.idx);
  const joined = chosen.map((c) => c.sentence).join(" ");
  return joined.length > maxLen + 40 ? `${joined.slice(0, maxLen).trim()}…` : joined;
}

function dedupeActions(actions: AssistantAction[], max = 5): AssistantAction[] {
  const seen = new Set<string>();
  const out: AssistantAction[] = [];
  for (const a of actions) {
    const key = `${a.href.toLowerCase()}|${a.label.toLowerCase()}`;
    if (!a.href || seen.has(key)) continue;
    // Allow strictly relative site links, https/http, or mailto
    if (!a.href.startsWith("/") && !/^https?:\/\//i.test(a.href) && !/^mailto:/i.test(a.href)) {
      continue;
    }
    seen.add(key);
    out.push(a);
    if (out.length >= max) break;
  }
  return out;
}

function formatFounderLinksLine(f: FounderContact): string[] {
  const lines: string[] = [];
  const socials = founderSocialEntries(f);
  if (socials.length > 0) {
    lines.push(
      `• **Social profiles:** ${socials.map((s) => `[${s.label}](${s.url})`).join(" · ")}`,
    );
  }
  if (f.links.length > 0) {
    lines.push(
      `• **Essential links:** ${f.links.map((l) => `[${l.label}](${l.url})`).join(" · ")}`,
    );
  }
  if (f.videos.length > 0) {
    const vidNames = f.videos
      .map((v, i) => v.title || `Video ${i + 1}`)
      .join(", ");
    lines.push(
      `• **Featured ${f.videos.length === 1 ? "video" : "videos"}:** ${vidNames} *(watch on the [Founders page](/founders))*`,
    );
  }
  if (f.gallery.length > 0) {
    lines.push(
      `• **Photo gallery:** ${f.gallery.length} published ${f.gallery.length === 1 ? "photo" : "photos"} on the [Founders page](/founders)`,
    );
  }
  return lines;
}

function platformSocialEntries(social?: Record<string, string>) {
  const labels: Record<string, string> = {
    linkedin: "LinkedIn",
    facebook: "Facebook",
    instagram: "Instagram",
    x: "X / Twitter",
    tiktok: "TikTok",
    youtube: "YouTube",
    github: "GitHub",
    website: "Website",
    whatsapp: "WhatsApp",
    email: "Email",
  };
  return Object.entries(social || {})
    .map(([k, v]) => {
      const clean = String(v || "").trim();
      const valid =
        /^https?:\/\//i.test(clean) || /^mailto:/i.test(clean) ? clean : "";
      return { id: k, label: labels[k] || k, url: valid };
    })
    .filter((x) => Boolean(x.url));
}

function formatServiceDetail(s: AssistantService): string {
  const parts: string[] = [];
  parts.push(`**${s.title}**${s.category ? ` _(${s.category})_` : ""}`);
  if (s.description) parts.push(`• **Overview:** ${cleanPublicField(s.description)}`);
  if (s.learning_purpose && s.learning_purpose !== s.description) {
    parts.push(`• **Learning purpose:** ${cleanPublicField(s.learning_purpose)}`);
  }
  if (s.inclusions) {
    parts.push(`• **What's included:** ${cleanPublicField(s.inclusions)}`);
  }
  if (s.exclusions) {
    parts.push(`• **Not included (integrity boundary):** ${cleanPublicField(s.exclusions)}`);
  }
  if (s.format) {
    parts.push(`• **Delivery format:** ${s.format}`);
  }
  const turnaround = cleanPublicField(
    s.turnaround_placeholder,
    "Scheduling and turnaround are confirmed by staff before acceptance.",
  );
  parts.push(`• **Turnaround:** ${turnaround}`);
  if (s.price_label) {
    parts.push(`• **Published rate:** ${s.price_label}`);
  } else {
    parts.push(
      `• **Pricing:** ${cleanPublicField(
        s.price_placeholder,
        "Confirmed via written quote after reviewing your scope and timeline.",
      )}`,
    );
  }
  return parts.join("\n");
}

function resolveFollowUp(
  lower: string,
  history: AssistantHistoryTurn[],
  contacts: FounderContact[],
  uniqueServices: AssistantService[],
): { founderKey: "pardon" | "tatenda" | null; service: AssistantService | null } {
  if (!Array.isArray(history) || history.length === 0) {
    return { founderKey: null, service: null };
  }
  const recent = history.slice(-6).reverse();
  const hasPronounForPerson = hasAny(lower, [
    /\b(he|him|his|himself)\b/,
    /\b(she|her|hers)\b/,
    /^(email|phone|number|whatsapp|linkedin|facebook|tiktok|instagram|youtube|github|website|portfolio|video|videos|links|bio|biography|role|photo|contact)\??$/,
    /\b(his|that founder'?s)\b/,
  ]);
  const hasPronounForService = hasAny(lower, [
    /\b(it|that|this service|that service|that one|this one)\b/,
    /\b(what'?s included|what is included|inclusions|exclusions|is it online|in-?person|turnaround|how long|how much)\b/,
  ]);

  let founderKey: "pardon" | "tatenda" | null = null;
  if (hasPronounForPerson) {
    for (const turn of recent) {
      const t = String(turn.text || "").toLowerCase();
      const mentionsPardon = t.includes("pardon") || t.includes("shumba");
      const mentionsTatenda = t.includes("tatenda") || t.includes("makuvaza") || t.includes("tatmaq");
      if (mentionsTatenda && !mentionsPardon) {
        founderKey = "tatenda";
        break;
      }
      if (mentionsPardon && !mentionsTatenda) {
        founderKey = "pardon";
        break;
      }
      // If user explicitly named one in the last user message
      if (turn.role === "user") {
        const hit = contacts.find(
          (c) => t.includes(c.shortName.toLowerCase()) || t.includes(c.name.toLowerCase()),
        );
        if (hit) {
          founderKey = hit.key;
          break;
        }
      }
    }
  }

  let service: AssistantService | null = null;
  if (hasPronounForService) {
    for (const turn of recent) {
      const t = String(turn.text || "").toLowerCase();
      const hits = uniqueServices.filter((s) => t.includes(s.title.toLowerCase()));
      if (hits.length === 1) {
        service = hits[0];
        break;
      }
    }
  }

  return { founderKey, service };
}

/** Expand academic/student phrasing so queries match live service descriptions accurately. */
function expandServiceQueryTokens(lower: string, tokens: string[]): string[] {
  const extra: string[] = [];
  const rules: [RegExp, string[]][] = [
    [/\b(apa|harvard|mla|chicago|ieee|vancouver|bibliograph|in-text|reference list|cite|citing)\b/, ["citation", "referencing", "bibliography"]],
    [/\b(spss|stata|python|sql|excel|quantitative|anova|regression|chi-square|econometric|data science|coding|dataset|visuali[sz]ation)\b/, ["statistics", "data", "analysis", "instruction"]],
    [/\b(dissertation|thesis|chapter|qualitative|mixed methods|sampling|survey|questionnaire|research design|literature review|literature gap|ethics)\b/, ["research", "methodology", "guidance"]],
    [/\b(proofread|grammar|spelling|punctuation|clarity|polish|language check|copyedit|line edit|formatting)\b/, ["proofreading", "editing"]],
    [/\b(topic|brainstorm|researchable|narrow down|title idea|research question)\b/, ["topic", "formulation"]],
    [/\b(proposal|synopsis|concept note|objectives)\b/, ["proposal", "writing", "guidance"]],
    [/\b(o[\s-]?level|a[\s-]?level|o\/a|zimsec|cambridge|igcse|high school|secondary|heritage|calm|school project)\b/, ["level", "projects"]],
    [/\b(essay|paragraph|argument|academic writing|drafting|note-taking|exam prep|time management|study plan|study habit|paraphras)\b/, ["study", "skills", "academic", "writing"]],
    [/\b(tutor|coach|one-to-one|1-on-1|module|lesson|class|subject|live session|in-person|face to face)\b/, ["tutoring", "coaching", "module"]],
  ];
  for (const [re, words] of rules) {
    if (re.test(lower)) extra.push(...words);
  }
  return uniqueStrings([...tokens, ...extra]);
}

export const STARTER_SUGGESTIONS = [
  "What services do you offer?",
  "Tell me about the founders",
  "What payment methods do you accept?",
  "How do I get a written quote?",
  "How do I book an appointment?",
  "How do I download the app?",
  "How can I contact the founders?",
  "What is your academic integrity policy?",
];

export function summarizePublicKnowledge(ctx: AssistantContext): KnowledgeSummary {
  const uniqueServices = deduplicateServices(ctx.services || []);
  const contacts = buildFounderContacts(ctx.founders, ctx.business);
  const channels = buildPaymentChannels(ctx.payments);
  const app = ctx.app_downloads || {};
  const storeCount = [
    app.android_apk_url,
    app.ios_store_url,
    app.windows_installer_url,
    app.macos_installer_url,
  ].filter((u) => Boolean(safeHttpUrl(u))).length;

  const currencies = String(ctx.payments?.currencies || "USD, ZWG (ZiG), ZAR, EUR, GBP")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  return {
    services: uniqueServices.length,
    faqs: (ctx.faqs || []).length,
    resources: (ctx.resources || []).length,
    testimonials: (ctx.testimonials || []).length || ctx.testimonialCount || 0,
    policies: (ctx.policies || []).length,
    founders: contacts.length,
    foundersWithBio: contacts.filter((c) => Boolean(c.bio)).length,
    founderLinks: contacts.reduce((sum, c) => sum + c.links.length + founderSocialEntries(c).length, 0),
    founderVideos: contacts.reduce((sum, c) => sum + c.videos.length, 0),
    paymentChannels: channels.length,
    publishedAccountNumbers: channels.filter((c) => Boolean(c.account)).length,
    currencies,
    appStoreLinks: storeCount,
  };
}

export function generateAssistantReply(
  rawMessage: string,
  ctx: AssistantContext,
  history: AssistantHistoryTurn[] = [],
): AssistantResponse {
  const input = String(rawMessage || "").trim().slice(0, 600);
  const lower = input.toLowerCase();
  const tokens = tokenize(input);
  const stems = tokens.map(stem);

  const brandName = String(ctx.business?.name || "ACADEMIC SUPPORT PLATFORM").trim();
  const legalNameRaw = String(ctx.business?.legal_name || "").trim();
  const legalName =
    !legalNameRaw || legalNameRaw.toLowerCase() === "the partnership"
      ? brandName
      : legalNameRaw;
  const contacts = buildFounderContacts(ctx.founders, ctx.business);
  const pardon = contacts[0];
  const tatenda = contacts[1];
  const channels = buildPaymentChannels(ctx.payments);
  const emails = uniqueEmails(contacts, ctx.business?.public_email);
  const platformSocials = platformSocialEntries(ctx.social);
  const uniqueServices = deduplicateServices(ctx.services || []);
  const publishedResources = ctx.resources || [];
  const publishedPolicies = ctx.policies || [];
  const publishedTestimonials = ctx.testimonials || [];
  const activeFaqs = ctx.faqs || [];

  const founderWaActions = (msg?: string, onlyKey?: "pardon" | "tatenda"): AssistantAction[] =>
    contacts
      .filter((c) => c.whatsapp && (!onlyKey || c.key === onlyKey))
      .map((c) => ({
        label: `WhatsApp ${c.shortName}`,
        href: whatsappHrefFor(
          c.whatsapp,
          msg ||
            `Hello ${c.name} (${brandName}), I chatted with the website assistant and would like help.`,
        ),
        external: true,
        tone: "whatsapp" as const,
      }));

  // ── 0. Empty message ──
  if (!input) {
    return {
      reply:
        `Hello! I'm the built-in AI assistant for **${brandName}**.\n\n` +
        `I answer questions using all the live public details published by co-founders **${pardon.name}** and **${tatenda.name}** — including our **${uniqueServices.length} active services**, **founder biographies, links & videos**, **written quotes & commercial terms**, **accepted payment methods**, **1-on-1 appointments**, **online enquiries**, **app download guides**, **FAQs**, **published learning resources**, and **academic integrity standards**.\n\n` +
        `What would you like to know?`,
      actions: [
        { label: "Browse Services", href: "/services", tone: "primary" },
        { label: "Meet the Founders", href: "/founders", tone: "neutral" },
        { label: "Payment Methods", href: "/payments", tone: "neutral" },
        { label: "Contact Us", href: "/contact", tone: "neutral" },
      ],
      suggestions: STARTER_SUGGESTIONS.slice(0, 4),
      topics: ["welcome"],
    };
  }

  // ── 1. Academic integrity / ghostwriting boundary (always top priority!) ──
  if (
    hasAny(lower, [
      /\bwrite my (assignment|essay|dissertation|thesis|paper|project|exam|coursework|homework|proposal|chapter|report)\b/,
      /\bdo my (assignment|homework|exam|test|quiz|essay|project|coursework|lab)\b/,
      /\bcomplete my (assignment|exam|dissertation|test|project|essay|coursework)\b/,
      /\bsit my (exam|test|quiz)\b/,
      /\btake my (exam|test|quiz)\b/,
      "ghostwrit",
      "ghost writ",
      "cheat",
      "contract cheating",
      "impersonat",
      "bypass turnitin",
      "evade turnitin",
      "beat turnitin",
      "beat ai detector",
      "bypass ai detector",
      "evade ai detector",
      "hide ai",
      "humanize to bypass",
      "fabricate data",
      "fake data",
      "make up data",
      "fake citation",
      "fake reference",
      "falsify",
    ])
  ) {
    return {
      reply:
        `At **${brandName}**, we protect your academic integrity and support **student-authored work only**. We never write assessed submissions for students, sit exams/tests, fabricate data or citations, impersonate learners, or help evade similarity/AI detectors.\n\n` +
        `Here is how we **can** help you legitimately:\n` +
        `• **Topic formulation & research proposal guidance** (structure, objectives, feasibility, literature gaps)\n` +
        `• **1-on-1 tutoring & module coaching** (live sessions, practice questions, study plans)\n` +
        `• **Methodology & statistics/data analysis instruction** (SPSS, STATA, Python, SQL, Excel)\n` +
        `• **Proofreading, editing suggestions & structure feedback** within your institution's rules\n` +
        `• **Citation & referencing coaching** (Harvard, APA, MLA, Chicago)\n\n` +
        `Would you like to request legitimate guidance or book a coaching session with our co-founders?`,
      actions: [
        { label: "Integrity Policy", href: "/integrity-policy", tone: "neutral" },
        { label: "Browse Services", href: "/services", tone: "primary" },
        ...founderWaActions(
          `Hello (${brandName}), I would like legitimate tutoring / research guidance on my coursework.`,
        ),
      ],
      suggestions: [
        "What services do you offer?",
        "How do I book an appointment?",
        "How do I get a written quote?",
      ],
      topics: ["integrity-boundary"],
    };
  }

  // ── 2. Pure Shona gratitude edge case ("tatenda" alone = "thank you") ──
  if (/^(tatenda(\s+(hako|zvikuru|zvakanyanya|shamwari|mwana|baba|amai))?|mazvita|siyabonga|ngiyabonga|thank(s|\s+you)(\s+(so much|very much|a lot))?|appreciate(\s+it)?|cheers|bye|goodbye|see you|good night)[!.\s]*$/i.test(input)) {
    const isShonaTatenda = /^tatenda\b/i.test(input);
    return {
      reply:
        `You're very welcome! Wishing you every success in your studies. Feel free to ask another question anytime or message **${pardon.name}** or **${tatenda.name}** directly.` +
        (isShonaTatenda
          ? `\n\n*(If you were looking for Co-Founder **${tatenda.name}** instead, tap below or ask **"Tell me about Tatenda Makuvaza"**!)*`
          : ""),
      actions: isShonaTatenda
        ? [
            { label: `Meet ${tatenda.name}`, href: "/founders", tone: "primary" },
            ...founderWaActions(undefined, "tatenda"),
          ]
        : [
            ...founderWaActions(),
            { label: "Contact Page", href: "/contact", tone: "neutral" },
          ],
      suggestions: isShonaTatenda
        ? [
            "Tell me about Tatenda Makuvaza",
            "What services do you offer?",
            "How can I contact the founders?",
          ]
        : ["What services do you offer?", "What payment methods do you accept?"],
      topics: ["thanks"],
    };
  }

  // ── 3. About the AI assistant itself ──
  if (
    hasAny(lower, [
      /\b(who|what) are you\b/,
      /\bwhat can you (do|answer|help with)\b/,
      /\bhow (does|do) (this|the) (ai|assistant|chatbot|bot) work\b/,
      /\bare you (a )?(human|real person|robot|bot|ai|chatgpt|openai)\b/,
      /\bwhat (data|info|information|sources) do you (use|have|know)\b/,
    ])
  ) {
    const stats = summarizePublicKnowledge(ctx);
    return {
      reply:
        `I'm the **built-in AI assistant for ${brandName}** — a privacy-first assistant running directly inside our platform with **no third-party AI vendor sharing**.\n\n` +
        `**Live public founder details I currently draw from:**\n` +
        `• **Services:** ${stats.services} active published learning-support offerings (descriptions, inclusions, exclusions, formats & rates)\n` +
        `• **Co-Founders:** ${pardon.name} & ${tatenda.name} — biographies (${stats.foundersWithBio}/2 published), direct contacts, ${stats.founderLinks} social/essential links${stats.founderVideos > 0 ? `, and ${stats.founderVideos} featured video${stats.founderVideos === 1 ? "" : "s"}` : ""}\n` +
        `• **Payments & Commercial Terms:** ${stats.paymentChannels} payment channels (${stats.currencies.join(", ")}), quote validity, deposit, revision & refund rules\n` +
        `• **FAQs, Resources & Policies:** ${stats.faqs} active FAQs, ${stats.resources} published study guides, ${stats.policies} published policies, and ${stats.testimonials} verified student testimonials\n` +
        `• **Platform Tools:** Online enquiries (\`/contact\`), 1-on-1 appointments (\`/dashboard/appointments\`), and app install guides (\`/download\`)\n\n` +
        `I never access private student orders, invoices, passwords, or internal staff records. Whenever the founders publish updates in their admin panel, my answers update automatically.`,
      actions: [
        { label: "Browse Services", href: "/services", tone: "primary" },
        { label: "Meet the Founders", href: "/founders", tone: "neutral" },
        { label: "Contact Founders", href: "/contact", tone: "neutral" },
      ],
      suggestions: STARTER_SUGGESTIONS.slice(0, 4),
      topics: ["about-assistant"],
    };
  }

  // ── 4. Pure greeting (no actual question attached) ──
  if (
    /^(hello|hi|hey|hie|helo|good morning|good afternoon|good evening|mhoro|mhoroi|makadii|makadini|salibonani|linjani|greetings|yo|sup|how are you|howzit)[\s!.,?]*$/i.test(
      input,
    )
  ) {
    return {
      reply:
        `Hello! 👋 Welcome to **${brandName}** — *Learn with confidence. Study with integrity.*\n\n` +
        `I can answer your questions immediately using our live published information:\n` +
        `• **Services** (${uniqueServices.length > 0 ? `${uniqueServices.length} active options` : "tutoring, research, statistics & editing"})\n` +
        `• **Co-Founders** — full details, bios, videos & links for **${pardon.name}** & **${tatenda.name}**\n` +
        `• **Written quotes, pricing & commercial terms**\n` +
        `• **Payment methods** (POSB USD/ZWG, EcoCash, InnBucks, OneMoney & international)\n` +
        `• **1-on-1 Appointments, online enquiries & downloading the ASP app**\n\n` +
        `What can I help you with today?`,
      actions: [
        { label: "Browse Services", href: "/services", tone: "primary" },
        { label: "Meet the Founders", href: "/founders", tone: "neutral" },
        { label: "Payment Methods", href: "/payments", tone: "neutral" },
      ],
      suggestions: STARTER_SUGGESTIONS.slice(0, 4),
      topics: ["greeting"],
    };
  }

  // ── Resolve conversational follow-ups from prior turns ──
  const followUp = resolveFollowUp(lower, history, contacts, uniqueServices);

  // ── Collect matching sections (enables rich compound multi-topic answers!) ──
  const sections: SectionDraft[] = [];

  // A. Specific founder match (by name, follow-up pronoun, OR unique bio/link/video keywords!)
  const explicitPardon = hasAny(lower, [/\bpardon\b/, /\bshumba\b/, "social work", "social development"]);
  const explicitTatenda = hasAny(lower, [
    /\btatenda\b/,
    /\bmakuvaza\b/,
    "tatmaq",
    "forensic accounting",
    "data analytics academy",
    "tatmansinghmaxhal",
    "data visualization",
    "financial intelligence",
  ]);
  const asksBothFounders =
    (explicitPardon && explicitTatenda) ||
    hasAny(lower, [
      /\bfounders?\b/,
      /\bco-?founders?\b/,
      "who runs",
      "who owns",
      "who started",
      "who created",
      "who is behind",
      "who are you guys",
      "about the platform",
      "about asp",
      "about academic support",
      "about you",
      "leadership",
      "management team",
      "your team",
      "meet the team",
      "biography",
      "biographies",
      /\bbios?\b/,
    ]);

  // Also check if query strongly hits a single founder's live published bio, custom links, or video titles
  let bioMatchedFounder: FounderContact | null = null;
  if (!explicitPardon && !explicitTatenda && !asksBothFounders && tokens.length > 0) {
    const fScores = contacts.map((f) => {
      const fText = [
        f.name,
        f.role,
        f.bio,
        ...f.links.map((l) => `${l.label} ${l.url}`),
        ...f.videos.map((v) => v.title || ""),
        ...f.gallery.map((g) => g.caption || ""),
      ]
        .filter(Boolean)
        .join(" ");
      return { f, score: scoreTextMatch(tokens, stems, lower, fText, 1) };
    });
    fScores.sort((a, b) => b.score - a.score);
    if (fScores[0] && fScores[0].score >= 5 && fScores[0].score > (fScores[1]?.score || 0) + 2) {
      bioMatchedFounder = fScores[0].f;
    }
  }

  const targetFounderKey: "pardon" | "tatenda" | null =
    explicitPardon && !explicitTatenda
      ? "pardon"
      : explicitTatenda && !explicitPardon
        ? "tatenda"
        : bioMatchedFounder
          ? bioMatchedFounder.key
          : !asksBothFounders && followUp.founderKey
            ? followUp.founderKey
            : null;

  const isAskingSpecificFounderField = hasAny(lower, [
    "email", "phone", "call", "number", "whatsapp", "linkedin", "facebook",
    "tiktok", "instagram", "youtube", "github", "twitter", /\bx\b/, "website",
    "portfolio", "video", "photo", "picture", "gallery", "link", "social", "bio", "role",
  ]);

  if (targetFounderKey) {
    const f = contacts.find((c) => c.key === targetFounderKey) || pardon;
    const socials = founderSocialEntries(f);
    const highlightLines: string[] = [];

    if (lower.includes("email") && f.email) {
      highlightLines.push(`📧 **Direct email:** \`${f.email}\``);
    }
    if (hasAny(lower, ["phone", "call", "number", "whatsapp"]) && f.phone) {
      highlightLines.push(
        `📱 **Phone / WhatsApp:** \`${f.phone}\`${f.whatsappUrl ? ` — [Message on WhatsApp](${f.whatsappUrl})` : ""}`,
      );
    }
    for (const s of socials) {
      if (lower.includes(s.id) || (s.id === "x" && lower.includes("twitter")) || (s.id === "website" && lower.includes("portfolio"))) {
        highlightLines.push(`🔗 **${s.label}:** [${s.label}](${s.url})`);
      }
    }
    if (hasAny(lower, ["video", "watch", "intro", "visualization"])) {
      if (f.videos.length > 0) {
        highlightLines.push(
          `🎬 **Published ${f.videos.length === 1 ? "video" : "videos"}:** ${f.videos
            .map((v, i) => `**${v.title || `Video ${i + 1}`}**`)
            .join(", ")} — watch directly on the [Founders page](/founders).`,
        );
      } else {
        highlightLines.push(`🎬 **Videos:** ${f.shortName} has not published a featured video yet.`);
      }
    }
    if (hasAny(lower, ["link", "portfolio", "academy", "tatmaq", "website"]) && f.links.length > 0) {
      highlightLines.push(
        `🌐 **Published essential links:** ${f.links.map((l) => `[${l.label}](${l.url})`).join(" · ")}`,
      );
    }

    const bioBlock = f.bio
      ? f.bio
      : `${f.name} serves as **${f.role}**. A fuller written biography has not been published yet — you can connect directly using the contact details below.`;

    const detailLines = [
      `**${f.name}** — *${f.role}*`,
      ...(highlightLines.length > 0 ? ["", ...highlightLines] : []),
      "",
      bioBlock,
      "",
      `• **Email:** ${f.email || "Available via Contact page"}`,
      `• **Phone / WhatsApp:** ${f.phone || "Available via Contact page"}`,
      ...formatFounderLinksLine(f),
    ];

    const fActions: AssistantAction[] = [
      { label: "View Founders Page", href: "/founders", tone: "primary" },
      ...founderWaActions(`Hello ${f.name} (${brandName}), I would like to connect with you.`, f.key),
    ];
    for (const l of f.links.slice(0, 1)) {
      fActions.push({ label: l.label, href: l.url, external: true, tone: "neutral" });
    }
    if (f.email) {
      fActions.push({
        label: `Email ${f.shortName}`,
        href: `mailto:${encodeURIComponent(f.email)}?subject=${encodeURIComponent(`Enquiry — ${brandName}`)}`,
        external: true,
        tone: "neutral",
      });
    }

    sections.push({
      id: `founder-${f.key}`,
      heading: f.name,
      body: detailLines.join("\n"),
      actions: fActions,
      suggestions: [
        f.key === "tatenda"
          ? `Tell me about ${pardon.name}`
          : `Tell me about ${tatenda.name}`,
        "What services do you offer?",
        "How do I book an appointment?",
      ],
      priority: 10,
    });
  } else if (asksBothFounders) {
    const blocks = contacts.map((f) => {
      const bioText = f.bio
        ? f.bio
        : `Biography pending owner update. Available directly for enquiries and written quotes.`;
      const extras = formatFounderLinksLine(f);
      return [
        `**${f.name}** — *${f.role}*`,
        bioText,
        `• **Email:** ${f.email} · **Phone / WhatsApp:** ${f.phone}`,
        ...extras,
      ].join("\n");
    });

    const address = String(ctx.business?.address || "").trim();
    const structure = String(ctx.business?.structure || "").trim();

    sections.push({
      id: "founders-overview",
      heading: `Meet the Co-Founders of ${brandName}`,
      body:
        `**${legalName}** is co-founded and led directly by **${pardon.name}** and **${tatenda.name}**` +
        `${structure ? ` *(${structure})*` : ""}. Both co-founders are available personally to discuss learning goals, research support, and written quotes.\n\n` +
        `${blocks.join("\n\n")}` +
        `${address ? `\n\n📍 **Business address:** ${address}` : ""}`,
      actions: [
        { label: "Open Founders Page", href: "/founders", tone: "primary" },
        ...founderWaActions(),
        { label: "Contact Page", href: "/contact", tone: "neutral" },
      ],
      suggestions: [
        "What services do you offer?",
        "How do I get a written quote?",
        "What payment methods do you accept?",
      ],
      priority: 12,
    });
  }

  // B. App Download / Installation (PWA + optional native store URLs)
  if (
    hasAny(lower, [
      /\b(download|install|get)\s+(the\s+)?(asp\s+)?app\b/,
      /\bmobile app\b/,
      /\bdesktop app\b/,
      /\bweb app\b/,
      /\bpwa\b/,
      /\bapk\b/,
      "play store",
      "app store",
      "android",
      "iphone",
      "ipad",
      /\bios\b/,
      "macos",
      "macbook",
      "windows app",
      "desktop shortcut",
      "add to home screen",
      "add to dock",
      "do you have an app",
      "is there an app",
      "push notification",
      "install asp",
      "offline mode",
    ])
  ) {
    const app = ctx.app_downloads || {};
    const storeLines: string[] = [];
    if (safeHttpUrl(app.android_apk_url)) {
      storeLines.push(`• **Android Play Store / APK:** [Open link](${safeHttpUrl(app.android_apk_url)})`);
    }
    if (safeHttpUrl(app.ios_store_url)) {
      storeLines.push(`• **iOS App Store:** [Open link](${safeHttpUrl(app.ios_store_url)})`);
    }
    if (safeHttpUrl(app.windows_installer_url)) {
      storeLines.push(`• **Windows Installer:** [Open link](${safeHttpUrl(app.windows_installer_url)})`);
    }
    if (safeHttpUrl(app.macos_installer_url)) {
      storeLines.push(`• **macOS Installer / DMG:** [Open link](${safeHttpUrl(app.macos_installer_url)})`);
    }

    const deviceLines: string[] = [];
    const askedAndroid = lower.includes("android") || lower.includes("apk") || lower.includes("play store");
    const askedIos = hasAny(lower, ["iphone", "ipad", /\bios\b/, "safari", "app store"]);
    const askedWin = lower.includes("windows") || lower.includes("pc");
    const askedMac = hasAny(lower, ["macos", "macbook", /\bmac\b/, "dock"]);
    const specificDevice = askedAndroid || askedIos || askedWin || askedMac;

    if (!specificDevice || askedAndroid) {
      deviceLines.push(
        `• **Android (Chrome / Edge / Samsung Internet):** Open the site → tap **Install Now** on \`/download\` (or browser menu ` +
          `⋮ → *Install app* / *Add to Home screen*).`,
      );
    }
    if (!specificDevice || askedIos) {
      deviceLines.push(
        `• **iPhone & iPad (Safari, iOS 15+):** Open in **Safari** → tap **Share** → **Add to Home Screen** → **Add**. *(Push alerts require iOS 16.4+ after adding to Home Screen.)*`,
      );
    }
    if (!specificDevice || askedWin) {
      deviceLines.push(
        `• **Windows 10 / 11 (Edge / Chrome / Brave):** Click the **Install icon** in the address bar (or menu → *Apps* → *Install Academic Support Platform*). A downloadable \`.url\` desktop shortcut is also on \`/download\`.`,
      );
    }
    if (!specificDevice || askedMac) {
      deviceLines.push(
        `• **Mac (macOS):** In **Safari (Sonoma+)** go to *File → Add to Dock…*, or install from Chrome/Edge. A \`.webloc\` shortcut is also on \`/download\`.`,
      );
    }

    sections.push({
      id: "app-download",
      heading: `Download the ${brandName} App`,
      body:
        `Yes! You can install **${brandName}** as a lightweight (~2 MB) standalone app on **Android, iPhone/iPad, Windows, and macOS** — free, always up to date, and with offline-aware navigation, multi-format file uploads (up to 50 MB), order tracking, appointments, and live notifications.\n\n` +
        `${deviceLines.join("\n")}` +
        `${storeLines.length > 0 ? `\n\n**Direct store / installer links:**\n${storeLines.join("\n")}` : ""}`,
      actions: [
        { label: "Open App Download Page", href: "/download", tone: "primary" },
        { label: "Student Portal", href: "/login", tone: "neutral" },
      ],
      suggestions: [
        "How do I register an account?",
        "What file types can I upload?",
        "What services do you offer?",
      ],
      priority: 15,
    });
  }

  // C. Appointments & 1-on-1 Scheduling
  if (
    hasAny(lower, [
      "appointment",
      "book a session",
      "book session",
      "book a call",
      "book consultation",
      "consultation",
      "schedule a",
      "scheduling",
      "time slot",
      "meeting link",
      "reschedule",
      "cancel my session",
      "cancel appointment",
      "calendar file",
      /\bics\b/,
      /\bapt-\d/i,
      "google meet",
      /\bzoom\b/,
      "teams call",
    ])
  ) {
    sections.push({
      id: "appointments",
      heading: "1-on-1 Appointments & Consultations",
      body:
        `Registered students can request and manage 1-on-1 learning or consultation sessions directly inside the **Appointments** hub (\`/dashboard/appointments\`):\n` +
        `• **Request flow:** Submit your preferred date/time, topic, and duration — you receive a tracking code (e.g. \`APT-2026-0001\`). All student requests begin as **Pending staff review** until a founder or tutor confirms.\n` +
        `• **Confirmation & meeting links:** Staff or your assigned tutor can confirm your slot, propose an alternative time, or attach an official online meeting link.\n` +
        `• **Time zone & calendar export:** Supports time zone switching (default **Africa/Harare**) and one-click **\`.ics\` calendar export**.\n` +
        `• **Rescheduling / cancellation:** Please give at least **12 hours' notice** when requesting a reschedule or cancellation. Shared session notes keep everyone aligned.\n\n` +
        `Not registered yet? Send an enquiry on our **Contact** page (\`/contact\`) and our founders can schedule a consultation directly from your enquiry!`,
      actions: [
        { label: "Book Appointment", href: "/dashboard/appointments", tone: "primary" },
        { label: "Send Online Enquiry", href: "/contact", tone: "neutral" },
        ...founderWaActions(`Hello (${brandName}), I would like to schedule a consultation session.`),
      ],
      suggestions: [
        "How do I register an account?",
        "What services do you offer?",
        "How do I get a written quote?",
      ],
      priority: 18,
    });
  }

  // D. Plagiarism / Similarity Checker
  if (
    hasAny(lower, [
      "plagiarism",
      "similarity",
      "turnitin",
      "copyleaks",
      "ai detector",
      "originality report",
      "plagiar",
    ])
  ) {
    sections.push({
      id: "plagiarism",
      heading: "Plagiarism / Similarity Checker Status",
      body:
        `Our automated **Plagiarism / Similarity Checker** is currently **DISABLED pending licensing and legal review**. We never scrape or reverse-engineer Turnitin, Copyleaks, or any third-party tool without permission.\n\n` +
        `Before any document is ever sent to a future licensed provider, we will disclose the provider, purpose, data handling, storage location, retention, indexing/reuse, and deletion rules — and obtain your explicit consent.\n\n` +
        `**Important:** Similarity scores alone do **not** determine plagiarism. Instead, we offer **manual guidance**:\n` +
        `• **Citation & referencing guidance** — Harvard, APA, MLA, Chicago\n` +
        `• **Paraphrasing & synthesis coaching** — write clearly in your own words\n` +
        `• **Draft feedback** — structure, argument, and clarity within institutional rules\n` +
        `• **Academic integrity coaching** — avoiding accidental plagiarism`,
      actions: [
        { label: "Plagiarism Checker Info", href: "/plagiarism-checker", tone: "primary" },
        { label: "Citation Guidance", href: "/services/citation-referencing-guidance", tone: "neutral" },
        ...founderWaActions(),
      ],
      suggestions: [
        "What is your academic integrity policy?",
        "How do I get a written quote?",
        "What services do you offer?",
      ],
      priority: 20,
    });
  }

  // E. Payment Methods, Currencies & Proof of Payment
  if (
    hasAny(lower, [
      /\bpay(ing|ment|ments)?\b/,
      "ecocash",
      "innbucks",
      "onemoney",
      "netone",
      "posb",
      "bank transfer",
      "bank account",
      "bank deposit",
      /\bzig\b/,
      /\bzwg\b/,
      /\bzwl\b/,
      /\bzar\b/,
      /\beur\b/,
      /\bgbp\b/,
      "currency",
      "currencies",
      "paypal",
      "credit card",
      "debit card",
      /\bvisa\b/,
      "mastercard",
      "proof of payment",
      /\bpop\b/,
      "receipt",
      "account number",
      "mobile money",
      "wallet",
      "wire transfer",
      "international transfer",
    ])
  ) {
    const channelLines = channels.map((ch) =>
      ch.account
        ? `• **${ch.name}** (${ch.currency}): \`${ch.account}\` — ${ch.subtitle}`
        : `• **${ch.name}** (${ch.currency}) — ${ch.subtitle}. *Exact account number confirmed on your issued written invoice.*`,
    );
    const currencies = String(ctx.payments?.currencies || "USD, ZWG (ZiG), ZAR, EUR, GBP").trim();
    const other = String(ctx.payments?.other_methods || "").trim();
    const acctNote = String(ctx.payments?.account_holder_note || "").trim();
    const instr = String(ctx.payments?.instructions || "").trim();

    const depositRaw = String(ctx.commercial?.deposit_mode || "").trim();
    const depositLine =
      depositRaw && depositRaw.toLowerCase() !== "none"
        ? `• **Payment schedule:** ${depositRaw}\n`
        : "";
    const hasFiftySplit = /\b50%\b/.test(depositRaw);
    const stepTwo = hasFiftySplit
      ? `2. Settle the **50% deposit** before work commences, using your **invoice number** as the payment reference.\n`
      : `2. Transfer via your chosen channel using your **invoice number** as the payment reference.\n`;
    const stepFour = hasFiftySplit
      ? `4. Settle the remaining **50% balance** in full prior to delivery and release of the finished task.\n`
      : "";

    sections.push({
      id: "payments",
      heading: String(ctx.payments?.headline || "Accepted Payment Methods"),
      body:
        `${channelLines.join("\n")}\n\n` +
        `• **Accepted currencies:** ${currencies}\n` +
        depositLine +
        `${other ? `• **Other / international:** ${other}\n` : ""}` +
        `${acctNote ? `• **Verification:** ${acctNote}\n` : ""}\n` +
        `**How manual payment works:**\n` +
        `1. Request a written quote and receive your official invoice.\n` +
        stepTwo +
        `3. Submit proof of payment in your student portal (\`/dashboard/invoices\`) or via WhatsApp/email to **${pardon.shortName}** or **${tatenda.shortName}** for manual verification and an official printable branded PDF receipt.\n` +
        stepFour +
        `\n⚠️ **Security:** ${instr || "Never share your PIN, OTP, password, or full card number with anyone."} Automated online card and PayPal checkouts are currently disabled.`,
      actions: [
        { label: "View Payment Methods", href: "/payments", tone: "primary" },
        { label: "Submit Proof of Payment", href: "/dashboard/invoices", tone: "neutral" },
        ...founderWaActions(
          `Hello (${brandName}), I would like to confirm payment details / share proof of payment for my invoice.`,
        ),
      ],
      suggestions: [
        "How do I get a written quote?",
        "What are your refund and deposit rules?",
        "How can I contact the founders?",
      ],
      priority: 22,
    });
  }

  // F. Pricing, Written Quotes, Turnaround, Deposits, Refunds, Revisions
  const isPrivacyRetentionQuestion = hasAny(lower, [
    "privacy",
    "gdpr",
    "data protection",
    "personal data",
    "retain",
    "retention",
    "delete my data",
    "store my data",
  ]);
  const isAskingPricing = hasAny(lower, [
    "price",
    "pricing",
    "cost",
    "fee",
    "fees",
    "how much",
    "rate",
    "rates",
    "quote",
    "quotation",
    "invoice",
    "deposit",
    "refund",
    "money back",
    "revision",
    "turnaround",
    "deadline",
    "urgent",
    "express",
    "how fast",
    ...(!isPrivacyRetentionQuestion ? ["how long"] : []),
    "validity",
    "commercial term",
    "discount",
    "afford",
    "charge",
  ]);
  if (isAskingPricing) {
    const validity = ctx.commercial?.quote_validity_days ?? 14;
    const depositRaw = String(ctx.commercial?.deposit_mode || "").trim();
    const deposit =
      depositRaw.toLowerCase() === "none"
        ? "No standard deposit requirement unless stated on your quote."
        : depositRaw || "Stated on your individual written quote.";
    const turnaround = String(
      ctx.commercial?.turnaround_rule || "Agree timing in the written quote.",
    );
    const refund = String(
      ctx.commercial?.refund_rule || "Refund terms must be confirmed in the written agreement.",
    );
    const revision = String(
      ctx.commercial?.revision_rule || "Agree any revision scope in the written quote.",
    );
    const pricingNote = String(
      ctx.homepage?.pricing_note || "A written quote is required before any engagement or payment.",
    );
    const ratedServices = uniqueServices.filter((s) => Boolean(s.price_label));
    const ratedBlock =
      ratedServices.length > 0
        ? `\n\n**Published active rates:**\n${ratedServices
            .slice(0, 8)
            .map((s) => `• **${s.title}:** ${s.price_label}`)
            .join("\n")}`
        : "";

    const quoteTemplate =
      `Hello (${brandName}), I would like to request a written quote.\n` +
      `• Subject / Module:\n• Academic Level:\n• Service Needed:\n• Target Deadline:\n• Brief Notes:`;

    sections.push({
      id: "pricing",
      heading: "Pricing, Written Quotes & Commercial Terms",
      body:
        `${pricingNote}${ratedBlock}\n\n` +
        `• **Quote validity:** ${validity} days (unless stated otherwise on your quote)\n` +
        `• **Deposits:** ${deposit}\n` +
        `• **Turnaround:** ${turnaround}\n` +
        `• **Revisions:** ${revision}\n` +
        `• **Refund review:** ${refund}\n\n` +
        `**To get a fast written quote**, share: **(1)** Subject/module, **(2)** Academic level, **(3)** Type of guidance needed, and **(4)** Target deadline — via our [online enquiry form](/contact) or WhatsApp below.`,
      actions: [
        ...founderWaActions(quoteTemplate),
        { label: "Payments & Terms", href: "/payments", tone: "primary" },
        { label: "Request Quote Online", href: "/contact", tone: "neutral" },
      ],
      suggestions: [
        "What payment methods do you accept?",
        "What services do you offer?",
        "How does it work?",
      ],
      priority: 24,
    });
  }

  // G. Contact Details, Online Enquiries & Official Social Media
  const asksGeneralContact =
    !targetFounderKey &&
    hasAny(lower, [
      "contact",
      "phone",
      "call",
      "telephone",
      "number",
      "whatsapp",
      "email",
      "reach",
      "talk to",
      "speak to",
      "human",
      "real person",
      "customer care",
      "customer service",
      ...(!isPrivacyRetentionQuestion ? ["enquir", "inquir"] : []),
      /\benq-\d/i,
      "contact form",
      "message you",
      "social media",
      "social link",
      "linkedin",
      "facebook",
      "tiktok",
      "instagram",
      "youtube",
      "github",
      "twitter",
    ]);
  if (asksGeneralContact) {
    const founderBlocks = contacts.map((f) => {
      const socials = founderSocialEntries(f);
      const socialLine = socials.length
        ? `\n  Social: ${socials.map((s) => `[${s.label}](${s.url})`).join(" · ")}`
        : "";
      const linkLine = f.links.length
        ? `\n  Links: ${f.links.map((l) => `[${l.label}](${l.url})`).join(" · ")}`
        : "";
      return `• **${f.name}** _(${f.role})_\n  Email: \`${f.email}\` · Phone / WhatsApp: \`${f.phone}\`${socialLine}${linkLine}`;
    });
    const platformLine =
      platformSocials.length > 0
        ? `\n\n**Official platform channels:** ${platformSocials
            .map((s) => `[${s.label}](${s.url})`)
            .join(" · ")}`
        : "";
    const address = String(ctx.business?.address || "").trim();
    const mailBoth =
      emails.length > 1
        ? `mailto:${emails.map((e) => encodeURIComponent(e)).join(",")}?subject=${encodeURIComponent(`Enquiry — ${brandName}`)}`
        : emails[0]
          ? `mailto:${encodeURIComponent(emails[0])}`
          : "";
    const cActions: AssistantAction[] = [
      { label: "Open Contact & Enquiry Form", href: "/contact", tone: "primary" },
      ...founderWaActions(),
    ];
    if (mailBoth) {
      cActions.push({
        label: "Email Both Founders",
        href: mailBoth,
        external: true,
        tone: "neutral",
      });
    }

    sections.push({
      id: "contact",
      heading: "Direct Contact & Online Enquiries",
      body:
        `You can reach **either co-founder directly** or submit our **Online Enquiry Form** at \`/contact\` (every submission returns a tracking reference like \`ENQ-2026-0001\`, and lets you choose your preferred reply channel — Email, WhatsApp, or Phone):\n\n` +
        `${founderBlocks.join("\n\n")}` +
        `${address ? `\n\n📍 **Business address:** ${address}` : ""}` +
        `${platformLine}\n\n` +
        `Tip: Tap the green **WhatsApp Us** button in the bottom-right corner on any page to message ${pardon.shortName} or ${tatenda.shortName} immediately.`,
      actions: cActions,
      suggestions: [
        "Tell me about the founders",
        "How do I book an appointment?",
        "Where are you located?",
      ],
      priority: 26,
    });
  }

  // H. Specific service match (expanded academic synonyms + all live fields + follow-up support)
  const asksAllServices = hasAny(lower, [
    "all services",
    "what services",
    "which services",
    "list services",
    "list of services",
    "services do you offer",
    "services offered",
    "services available",
    "what do you offer",
    "what do you do",
    "full catalogue",
    "service catalogue",
    "service catalog",
    "your offerings",
  ]);

  if (uniqueServices.length > 0 && !asksAllServices && !isPrivacyRetentionQuestion) {
    const expandedTokens = expandServiceQueryTokens(lower, tokens);
    const expandedStems = expandedTokens.map(stem);

    const scored = uniqueServices
      .map((s) => {
        const titleScore = scoreTextMatch(expandedTokens, expandedStems, lower, s.title || "", 2.2);
        const catScore = scoreTextMatch(expandedTokens, expandedStems, lower, s.category || "", 1.5);
        const bodyText = [s.description, s.learning_purpose, s.inclusions, s.exclusions, s.format]
          .filter(Boolean)
          .join(" ");
        const bodyScore = scoreTextMatch(expandedTokens, expandedStems, lower, bodyText, 1.0);
        return { s, score: titleScore + catScore + bodyScore };
      })
      .filter((x) => x.score >= 5.5)
      .sort((a, b) => b.score - a.score);

    const matchedServices =
      scored.length > 0
        ? scored.slice(0, scored[0].score >= 12 ? 2 : 3).map((x) => x.s)
        : followUp.service && !targetFounderKey
          ? [followUp.service]
          : [];

    if (matchedServices.length > 0 && !(targetFounderKey && isAskingSpecificFounderField && scored.length === 0)) {
      const hasStrongIndependentHit =
        scored.length > 0 &&
        (!targetFounderKey || scored[0].score >= 9 || !lower.includes("visualization"));

      if (hasStrongIndependentHit || (!targetFounderKey && followUp.service)) {
        const blocks = matchedServices.map(formatServiceDetail);
        const sActions: AssistantAction[] = matchedServices.slice(0, 2).map((s) => ({
          label: s.title.length > 26 ? `${s.title.slice(0, 24)}…` : s.title,
          href: `/services/${s.slug}`,
          tone: "primary" as const,
        }));
        sActions.push(
          ...founderWaActions(
            `Hello (${brandName}), I would like a written quote for ${matchedServices[0].title}.`,
          ),
        );

        const svcDepositRaw = String(ctx.commercial?.deposit_mode || "").trim();
        const svcDepositLine =
          svcDepositRaw && svcDepositRaw.toLowerCase() !== "none"
            ? `\n\n**Payment terms:** ${svcDepositRaw}`
            : "";

        sections.push({
          id: "service-detail",
          heading:
            matchedServices.length === 1
              ? matchedServices[0].title
              : "Matching Learning Support Services",
          body:
            `Yes — here ${matchedServices.length === 1 ? "are the published details for our matching service" : "are our active services matching your question"}:\n\n` +
            `${blocks.join("\n\n")}${svcDepositLine}\n\n` +
            `All support preserves your authorship — we teach, guide, and critique while **you remain the author** of your work.`,
          actions: sActions,
          suggestions: [
            "How do I get a written quote?",
            "How do I book an appointment?",
            "What services do you offer?",
          ],
          priority: 28,
        });
      }
    }
  }

  // I. Full services catalogue
  if (
    asksAllServices ||
    (sections.length === 0 &&
      hasAny(lower, [/\bservices?\b/, "catalogue", "catalog", "what can you help", "subjects", "courses", "areas of support"]))
  ) {
    const listText =
      uniqueServices.length > 0
        ? uniqueServices
            .map((s, idx) => {
              const meta: string[] = [];
              if (s.format) meta.push(s.format);
              if (s.price_label) meta.push(s.price_label);
              return `${idx + 1}. **${s.title}**${meta.length ? ` _(${meta.join(" · ")})_` : ""}${s.description ? ` — ${cleanPublicField(s.description)}` : ""}`;
            })
            .join("\n")
        : `Tutoring & module coaching, research & methodology guidance, statistics/data analysis instruction (SPSS, Python, SQL, STATA), academic writing instruction, proofreading & editing (within institutional rules), citation & referencing guidance, study skills, O/A Level projects, topic formulation, and proposal guidance.`;

    const catDepositRaw = String(ctx.commercial?.deposit_mode || "").trim();
    const catDepositLine =
      catDepositRaw && catDepositRaw.toLowerCase() !== "none"
        ? `**Payment terms (all services):** ${catDepositRaw}\n\n`
        : "";

    sections.push({
      id: "services-catalogue",
      heading: `${String(ctx.service_page?.title || "Active Learning Support Services")} (${uniqueServices.length})`,
      body:
        `${listText}\n\n` +
        catDepositLine +
        `Every service supports **student-authored work only**. Ask me about **any specific service above** to see what's included, excluded, and delivery format!`,
      actions: [
        { label: "Open Full Catalogue", href: "/services", tone: "primary" },
        ...founderWaActions(
          `Hello (${brandName}), I would like help choosing a service and getting a written quote.`,
        ),
      ],
      suggestions: [
        "What is included in Statistics and Data Analysis?",
        "How do I get a written quote?",
        "What payment methods do you accept?",
      ],
      priority: 30,
    });
  }

  // J. Address, Location, Delivery Mode, Languages, Business Structure & Availability
  if (
    hasAny(lower, [
      "address",
      "office",
      "physical",
      "visit",
      "beeston",
      "mandara",
      "zimbabwe",
      "harare",
      "country",
      "countries",
      "international",
      "global",
      "worldwide",
      "abroad",
      "diaspora",
      "south africa",
      /\buk\b/,
      "remote",
      "location",
      "where are you",
      "where is asp",
      "based in",
      "language",
      "languages",
      "shona",
      "swahili",
      "kiswahili",
      "chinese",
      "ndebele",
      "english",
      "hours",
      "opening",
      "working hours",
      "available",
      "availability",
      "time zone",
      "timezone",
      "business structure",
      "legal name",
      "partnership",
      "registered",
      "official website",
      "canonical",
      "legit",
    ])
  ) {
    const address = String(ctx.business?.address || "").trim();
    const rawMarkets = String(ctx.business?.target_markets || "").trim();
    const markets = /^contact the partnership for current availability\.?$/i.test(rawMarkets)
      ? ""
      : rawMarkets;
    const structure = String(ctx.business?.structure || "").trim();
    const languages = String(ctx.business?.languages || "English").trim();
    const canonical = safeHttpUrl(ctx.business?.canonical_url);
    const inPersonCount = uniqueServices.filter((s) =>
      String(s.format || "").toLowerCase().includes("in-person"),
    ).length;

    sections.push({
      id: "location-identity",
      heading: "Location, Availability & Business Details",
      body:
        `• **Platform name:** ${brandName}${legalName !== brandName ? ` (${legalName})` : ""}\n` +
        `${structure ? `• **Business structure:** ${structure}\n` : ""}` +
        `${address ? `• **Physical address:** ${address}\n` : ""}` +
        `${markets ? `• **Markets & jurisdiction:** ${markets}\n` : ""}` +
        `• **Delivery:** Online learning support with flexible time-zone scheduling (default **Africa/Harare**)${inPersonCount > 0 ? `; selected tutoring & O/A Level services also offer **Online / In-person** support` : ""}.\n` +
        `• **Service language:** ${languages} *(contact the co-founders if you need help in another language)*.\n` +
        `• **Accepted currencies:** ${ctx.payments?.currencies || "USD, ZWG (ZiG), ZAR, EUR, GBP"}.` +
        `${canonical ? `\n• **Official website:** [${canonical}](${canonical})` : ""}`,
      actions: [
        { label: "Contact Founders", href: "/contact", tone: "primary" },
        ...founderWaActions(),
      ],
      suggestions: [
        "How can I contact the founders?",
        "What payment methods do you accept?",
        "How do I book an appointment?",
      ],
      priority: 32,
    });
  }

  // K. How it works / Ordering workflow
  if (
    hasAny(lower, [
      "how it works",
      "how does it work",
      "how to start",
      "get started",
      "place an order",
      "submit an order",
      "submit order",
      "new order",
      "how do i order",
      "how to order",
      "workflow",
      "process",
      "step by step",
      /\bsteps\b/,
      "onboarding",
    ])
  ) {
    const h = ctx.homepage || {};
    sections.push({
      id: "how-it-works",
      heading: `${String(h.how_title || "How it works")} at ${brandName}`,
      body:
        `1. **${h.step1_title || "Discuss"}:** ${h.step1_body || "Tell us about your learning goals."}\n` +
        `2. **${h.step2_title || "Agree scope"}:** ${h.step2_body || "Confirm the scope, timeline, and terms in writing with an official quote."}\n` +
        `3. **${h.step3_title || "Learn"}:** ${h.step3_body || "Receive guided support while remaining the author of your work."}\n\n` +
        `You can **send an enquiry** at \`/contact\` (with a tracking code \`ENQ-YYYY-NNNN\`), **create a student account** at \`/register\` to submit orders, upload files, book appointments, and download branded PDF invoices/receipts, or **message ${pardon.shortName} or ${tatenda.shortName}** on WhatsApp.`,
      actions: [
        { label: "Get Started / Register", href: "/register", tone: "primary" },
        { label: "Send Online Enquiry", href: "/contact", tone: "neutral" },
        { label: "Browse Services", href: "/services", tone: "neutral" },
      ],
      suggestions: [
        "How do I get a written quote?",
        "What file types can I upload?",
        "What payment methods do you accept?",
      ],
      priority: 34,
    });
  }

  // L. File uploads, supported formats, branded PDF/CSV/Excel exports
  if (
    hasAny(lower, [
      "upload",
      "file type",
      "file format",
      "file size",
      "50 mb",
      "attachment",
      "send document",
      "submit document",
      "pdf invoice",
      "download invoice",
      "download receipt",
      "download file",
      "export",
      /\bcsv\b/,
      /\bdocx?\b/,
      /\bpptx?\b/,
      /\bxlsx?\b/,
      "powerpoint",
      /\bzip\b/,
      "word document",
      "print invoice",
      "signed link",
      "order id",
      "track order",
      "track my order",
    ])
  ) {
    sections.push({
      id: "files-exports",
      heading: "File Uploads, Order Tracking & Exports",
      body:
        `Inside the signed-in **Student Portal** (\`/dashboard\`):\n` +
        `• **Multi-format uploads & downloads:** Exchange **PDF, Word, Excel, CSV, PowerPoint, photos, and ZIP archives** up to **50 MB** per file.\n` +
        `• **Security:** All documents are protected by HTTPS, row-level access controls, and expiring signed download links.\n` +
        `• **Order tracking:** Every request gets a dedicated **ASP Order ID** with status updates and real-time notifications when completed feedback/resources are uploaded.\n` +
        `• **Branded exports:** Print or save **PDF invoices & receipts** (featuring the official ASP crest logo, business address, and payment methods), export **CSV / Excel**, or share via Email/WhatsApp.`,
      actions: [
        { label: "Student Login", href: "/login", tone: "primary" },
        { label: "Download ASP App", href: "/download", tone: "neutral" },
      ],
      suggestions: [
        "How do I log in or register?",
        "How do I download the app?",
        "What payment methods do you accept?",
      ],
      priority: 36,
    });
  }

  // M. Accounts, Login, Register, Password Reset & Portals
  if (
    hasAny(lower, [
      "login",
      "log in",
      "sign in",
      "signin",
      "register",
      "sign up",
      "signup",
      "create account",
      "my account",
      "password",
      "forgot password",
      "reset password",
      "dashboard",
      "student portal",
      "tutor portal",
      "founder login",
    ])
  ) {
    sections.push({
      id: "accounts",
      heading: "Accounts & Portal Access",
      body:
        `• **New students:** Create an account at \`/register\` to submit requests, upload documents, book 1-on-1 appointments, and track invoices.\n` +
        `• **Returning students, tutors, staff & finance:** Sign in at \`/login\` (students → \`/dashboard\`, tutors → \`/tutor\`, staff → \`/manage\`, finance → \`/finance\`).\n` +
        `• **Forgot password?** Request a password-reset link at \`/forgot-password\`.\n` +
        `• **Co-Founders / Owners:** Sign in at \`/founder-login\`.`,
      actions: [
        { label: "Sign In", href: "/login", tone: "primary" },
        { label: "Register", href: "/register", tone: "neutral" },
        { label: "Reset Password", href: "/forgot-password", tone: "neutral" },
      ],
      suggestions: [
        "How do I book an appointment?",
        "How do I download the app?",
        "How does it work?",
      ],
      priority: 38,
    });
  }

  // N. Policies, Academic Integrity, Privacy & Terms (reads live published policies!)
  if (
    hasAny(lower, [
      "integrity",
      "policy",
      "policies",
      "privacy",
      "gdpr",
      "data protection",
      "personal data",
      "retain",
      "retention",
      "delete my data",
      "store my data",
      "confidential",
      "security",
      "legal",
      "terms of service",
      "terms and conditions",
      /\bterms\b/,
      "ethic",
      "third party",
    ])
  ) {
    const requestedType =
      isPrivacyRetentionQuestion || lower.includes("confidential")
        ? "privacy"
        : lower.includes("terms")
          ? "terms"
          : lower.includes("integrity") || lower.includes("ethic")
            ? "integrity"
            : null;

    const matchingPols = requestedType
      ? publishedPolicies.filter((p) => p.type.toLowerCase() === requestedType)
      : publishedPolicies;

    if (matchingPols.length > 0) {
      const polBlocks = matchingPols.slice(0, 3).map((p) => {
        const meta = [p.version ? `v${p.version.replace(/^v/i, "")}` : "", p.effective_date ? `Effective ${p.effective_date}` : ""]
          .filter(Boolean)
          .join(" · ");
        const excerpt = extractRelevantExcerpt(String(p.content || ""), tokens, stems, 320);
        return `• **${p.title}**${meta ? ` _(${meta})_` : ""}${excerpt ? `\n  ${excerpt}` : ""}`;
      });
      sections.push({
        id: "policies",
        heading: "Published Policies & Governance",
        body:
          `${polBlocks.join("\n\n")}\n\n` +
          `This built-in assistant only uses public platform information and does **not** send your personal data to external third-party AI vendors.`,
        actions: [
          { label: "Integrity Policy", href: "/integrity-policy", tone: "primary" },
          { label: "Privacy Notice", href: "/privacy", tone: "neutral" },
          { label: "Terms", href: "/terms", tone: "neutral" },
        ],
        suggestions: [
          "What services do you offer?",
          "How can I contact the founders?",
        ],
        priority: 17,
      });
    } else {
      const publishedNames = publishedPolicies.map((p) => p.title);
      sections.push({
        id: "policies",
        heading: "Policies, Privacy & Academic Integrity",
        body:
          `**${brandName}** maintains dedicated public pages for our **Academic Integrity Policy** (\`/integrity-policy\`), **Privacy Notice** (\`/privacy\`), **Terms of Service** (\`/terms\`), and **Accessibility Statement** (\`/accessibility\`).\n\n` +
          `• **Academic integrity standard:** We support **student-authored work only** — tutoring, methodology/statistics coaching, proofreading suggestions within institutional rules, and referencing guidance. No ghostwriting, cheating, or data/citation fabrication.\n` +
          `• **Privacy & AI data handling:** This built-in assistant runs inside our platform using **public information only** and never shares your messages with external third-party AI vendors.\n` +
          `• **Publication status:** ${
            publishedNames.length > 0
              ? `Published policies: ${publishedNames.join(", ")}. Any remaining policies are currently in draft review.`
              : `Our formal written policy versions are currently undergoing final founder review before publication. Please contact ${emails.join(" or ") || "our co-founders"} if you have privacy or legal questions before sharing personal information.`
          }`,
        actions: [
          { label: "Integrity Policy", href: "/integrity-policy", tone: "primary" },
          { label: "Privacy Notice", href: "/privacy", tone: "neutral" },
          { label: "Terms", href: "/terms", tone: "neutral" },
        ],
        suggestions: [
          "Is the plagiarism checker available?",
          "What services do you offer?",
          "How can I contact the founders?",
        ],
        priority: isPrivacyRetentionQuestion ? 17 : 39,
      });
    }
  }

  // O. Accessibility (WCAG 2.2 AA)
  if (
    hasAny(lower, [
      "accessibility",
      "accessible",
      "wcag",
      "screen reader",
      "keyboard nav",
      "contrast",
      "reduced motion",
      "low bandwidth",
      "slow internet",
      "disability",
      "visually impaired",
    ])
  ) {
    sections.push({
      id: "accessibility",
      heading: "Accessibility (WCAG 2.2 AA)",
      body:
        `We target **WCAG 2.2 AA** across the platform:\n` +
        `• Semantic markup, skip-to-content link, landmarks, and proper heading hierarchy\n` +
        `• Full keyboard navigation with visible focus indicators\n` +
        `• Large touch targets (44px+), readable typography, and ≥ 4.5:1 colour contrast\n` +
        `• Reduced-motion support and screen-reader labels\n` +
        `• Mobile-first and optimised for low-bandwidth connections\n\n` +
        `If you spot any accessibility barrier, please let our co-founders know on the Contact page or WhatsApp.`,
      actions: [
        { label: "Accessibility Statement", href: "/accessibility", tone: "primary" },
        { label: "Contact Us", href: "/contact", tone: "neutral" },
      ],
      suggestions: ["How can I contact the founders?", "How do I download the app?"],
      priority: 42,
    });
  }

  // P. Published Resources / Learning Guides (reads live `content_posts`!)
  if (
    hasAny(lower, [
      "resource",
      "resources",
      "study guide",
      "learning guide",
      "article",
      "articles",
      "blog",
      "posts",
      "free guide",
      "reading material",
    ])
  ) {
    if (publishedResources.length > 0) {
      const ranked = publishedResources
        .map((r) => ({
          r,
          score: scoreTextMatch(
            tokens,
            stems,
            lower,
            `${r.title} ${r.excerpt || ""} ${r.body || ""}`,
            1,
          ),
        }))
        .sort((a, b) => b.score - a.score);
      const top = ranked.slice(0, 4).map(({ r }) => {
        const snippet = r.excerpt
          ? cleanPublicField(r.excerpt)
          : extractRelevantExcerpt(String(r.body || ""), tokens, stems, 180);
        return `• **${r.title}**${snippet ? ` — ${snippet}` : ""}`;
      });
      sections.push({
        id: "resources",
        heading: `Published Resources & Learning Guides (${publishedResources.length})`,
        body: `${top.join("\n\n")}\n\nRead the full guides on our **Resources** page.`,
        actions: [{ label: "Open Resources", href: "/resources", tone: "primary" }],
        suggestions: ["What services do you offer?", "View FAQs & Help"],
        priority: 44,
      });
    } else {
      sections.push({
        id: "resources",
        heading: "Resources & Learning Guides",
        body:
          `Our **Resources & Learning Guides** page (\`/resources\`) hosts published study articles and referencing guides. No articles have been formally published yet — as soon as the co-founders publish new guides, they will appear there and I will be able to summarize them for you!\n\n` +
          `In the meantime, feel free to explore our **Citation & Referencing**, **Study Skills**, or **Research Guidance** services.`,
        actions: [
          { label: "Resources Page", href: "/resources", tone: "primary" },
          { label: "Browse Services", href: "/services", tone: "neutral" },
        ],
        suggestions: ["What services do you offer?", "What FAQs do you have?"],
        priority: 44,
      });
    }
  }

  // Q. Testimonials / Verified Reviews / Grade Guarantees
  if (
    hasAny(lower, [
      "testimonial",
      "review",
      "reviews",
      "feedback",
      "rating",
      "ratings",
      "success story",
      "success stories",
      "pass rate",
      "guarantee",
      "guaranteed grade",
      "past students",
    ])
  ) {
    const gradeNote = hasAny(lower, ["pass rate", "guarantee", "guaranteed"])
      ? `\n\n**About grades:** We never guarantee specific grades or marks — ethical academic support helps you build understanding and stronger skills while you remain the author of your assessed work.`
      : "";

    if (publishedTestimonials.length > 0) {
      const sample = publishedTestimonials.slice(0, 3).map((t) => {
        const stars = "★".repeat(Math.min(5, Math.max(1, Number(t.rating) || 5)));
        const meta = [t.role, t.service].filter(Boolean).join(" · ");
        return `• ${stars} *"${t.quote}"* — **${t.name}**${meta ? ` _(${meta})_` : ""}`;
      });
      sections.push({
        id: "testimonials",
        heading: `Verified Student Testimonials (${publishedTestimonials.length})`,
        body:
          `Every testimonial is from a real student who gave explicit consent:\n\n${sample.join("\n\n")}${gradeNote}`,
        actions: [{ label: "Read All Testimonials", href: "/testimonials", tone: "primary" }],
        suggestions: ["What services do you offer?", "How do I get a written quote?"],
        priority: 46,
      });
    } else {
      sections.push({
        id: "testimonials",
        heading: "Student Testimonials",
        body:
          `We currently have **no published student testimonials yet**. Our promise is strict: **we never publish fake reviews, placeholder quotes, or unverified success claims**. Verified feedback is added to \`/testimonials\` only when real students give explicit consent.${gradeNote}`,
        actions: [
          { label: "Testimonials Page", href: "/testimonials", tone: "primary" },
          { label: "Meet the Founders", href: "/founders", tone: "neutral" },
        ],
        suggestions: ["Tell me about the founders", "What services do you offer?"],
        priority: 46,
      });
    }
  }

  // R. Explicit FAQ list / published FAQ match (clean of internal draft tags!)
  const cleanFaqs = activeFaqs
    .map((f) => ({
      question: String(f.question || "").trim(),
      answer: cleanPublicField(f.answer),
      hasDraftTag: hasInternalMarker(f.answer),
      category: f.category || null,
    }))
    .filter((f) => f.question && f.answer);

  if (hasAny(lower, [/\bfaqs?\b/, "frequently asked", "help page", "common questions"])) {
    const publicSafeFaqs = cleanFaqs.filter((f) => !f.hasDraftTag);
    const displayFaqs = publicSafeFaqs.length > 0 ? publicSafeFaqs : [];
    const body =
      displayFaqs.length > 0
        ? `Here are our published FAQs:\n\n${displayFaqs
            .slice(0, 6)
            .map((f) => `• **${f.question}**\n  ${f.answer}`)
            .join("\n\n")}`
        : `You can read all active entries on our **FAQs & Help** page (\`/faq\`). You can also ask me directly about services, quotes, payment methods, appointments, plagiarism checking, or founder contacts for the latest confirmed details!`;

    sections.push({
      id: "faqs",
      heading: "FAQs & Help",
      body,
      actions: [{ label: "Open FAQs & Help", href: "/faq", tone: "primary" }],
      suggestions: [
        "What services do you offer?",
        "How do I get a written quote?",
        "What payment methods do you accept?",
      ],
      priority: 48,
    });
  }

  // ── If explicit sections matched, compose up to 3 focused sections cleanly! ──
  if (sections.length > 0) {
    // Sort by priority and cap at 3 so compound questions get full answers without walls of text
    sections.sort((a, b) => a.priority - b.priority);
    const chosen = sections.slice(0, 3);

    const reply =
      chosen.length === 1
        ? `### ${chosen[0].heading}\n${chosen[0].body}`
        : chosen.map((sec) => `### ${sec.heading}\n${sec.body}`).join("\n\n");

    const allActions = dedupeActions(chosen.flatMap((s) => s.actions), 5);
    const allSuggestions = uniqueStrings(chosen.flatMap((s) => s.suggestions)).slice(0, 4);

    return {
      reply,
      actions: allActions,
      suggestions: allSuggestions,
      topics: chosen.map((s) => s.id),
    };
  }

  // ── 5. Unified full-text search across ALL live published public records ──
  type SearchHit = {
    score: number;
    kind: string;
    title: string;
    excerpt: string;
    action: AssistantAction;
  };
  const hits: SearchHit[] = [];

  if (tokens.length > 0) {
    // Search clean FAQs (prefer non-draft FAQs strongly)
    for (const f of cleanFaqs) {
      if (f.hasDraftTag) continue;
      const sc =
        scoreTextMatch(tokens, stems, lower, f.question, 2) +
        scoreTextMatch(tokens, stems, lower, f.answer, 1);
      if (sc >= 3.5) {
        hits.push({
          score: sc,
          kind: "FAQ",
          title: f.question,
          excerpt: f.answer,
          action: { label: "All FAQs", href: "/faq", tone: "primary" },
        });
      }
    }

    // Search published resource articles (content_posts)
    for (const r of publishedResources) {
      const sc =
        scoreTextMatch(tokens, stems, lower, r.title, 2) +
        scoreTextMatch(tokens, stems, lower, r.excerpt || "", 1.5) +
        scoreTextMatch(tokens, stems, lower, r.body || "", 1);
      if (sc >= 3.5) {
        hits.push({
          score: sc,
          kind: "Learning Guide",
          title: r.title,
          excerpt: extractRelevantExcerpt(
            `${r.excerpt ? `${r.excerpt} ` : ""}${r.body || ""}`,
            tokens,
            stems,
            340,
          ),
          action: { label: "Read on Resources", href: "/resources", tone: "primary" },
        });
      }
    }

    // Search published policies
    for (const p of publishedPolicies) {
      const sc =
        scoreTextMatch(tokens, stems, lower, p.title, 2) +
        scoreTextMatch(tokens, stems, lower, p.content || "", 1);
      if (sc >= 3.5) {
        const href =
          p.type === "privacy"
            ? "/privacy"
            : p.type === "terms"
              ? "/terms"
              : "/integrity-policy";
        hits.push({
          score: sc,
          kind: "Published Policy",
          title: `${p.title}${p.version ? ` (${p.version})` : ""}`,
          excerpt: extractRelevantExcerpt(String(p.content || ""), tokens, stems, 320),
          action: { label: p.title, href, tone: "primary" },
        });
      }
    }

    // Search published founder bios, roles, custom links & video titles
    for (const f of contacts) {
      const combined = [
        f.role,
        f.bio,
        ...f.links.map((l) => `${l.label} (${l.url})`),
        ...f.videos.map((v) => `Video: ${v.title || "Featured video"}`),
        ...f.gallery.map((g) => g.caption || ""),
      ]
        .filter(Boolean)
        .join("\n");
      const sc =
        scoreTextMatch(tokens, stems, lower, `${f.name} ${f.role}`, 1.8) +
        scoreTextMatch(tokens, stems, lower, combined, 1.1);
      if (sc >= 3.0) {
        hits.push({
          score: sc,
          kind: "Co-Founder Profile",
          title: `${f.name} — ${f.role}`,
          excerpt: f.bio
            ? extractRelevantExcerpt(f.bio, tokens, stems, 420)
            : `Email: ${f.email} · Phone / WhatsApp: ${f.phone}`,
          action: { label: `Meet ${f.shortName}`, href: "/founders", tone: "primary" },
        });
      }
    }

    // Search active services (broader threshold)
    for (const s of uniqueServices) {
      const combined = [
        s.title,
        s.category,
        s.description,
        s.learning_purpose,
        s.inclusions,
        s.exclusions,
        s.format,
      ]
        .filter(Boolean)
        .join(" ");
      const sc = scoreTextMatch(tokens, stems, lower, combined, 1);
      if (sc >= 3.0) {
        hits.push({
          score: sc,
          kind: "Active Service",
          title: s.title,
          excerpt: `${cleanPublicField(s.learning_purpose || s.description)}${s.inclusions ? ` Included: ${cleanPublicField(s.inclusions)}.` : ""}${s.format ? ` Format: ${s.format}.` : ""}`,
          action: {
            label: s.title.length > 26 ? `${s.title.slice(0, 24)}…` : s.title,
            href: `/services/${s.slug}`,
            tone: "primary",
          },
        });
      }
    }

    // Search verified testimonials
    for (const t of publishedTestimonials) {
      const sc = scoreTextMatch(
        tokens,
        stems,
        lower,
        `${t.name} ${t.role || ""} ${t.service || ""} ${t.quote}`,
        1,
      );
      if (sc >= 3.5) {
        hits.push({
          score: sc,
          kind: "Student Testimonial",
          title: `${t.name}${t.role ? ` (${t.role})` : ""}`,
          excerpt: `"${t.quote}"`,
          action: { label: "View Testimonials", href: "/testimonials", tone: "neutral" },
        });
      }
    }
  }

  if (hits.length > 0) {
    hits.sort((a, b) => b.score - a.score);
    const topHits = hits.slice(0, 3);
    const formatted = topHits
      .map((h) => `• **${h.title}** _(${h.kind})_\n  ${h.excerpt}`)
      .join("\n\n");
    return {
      reply:
        `### From our published platform details\n` +
        `Here is the closest public information published by the founders matching your question:\n\n` +
        `${formatted}\n\n` +
        `Need more specific guidance? Message **${pardon.shortName}** or **${tatenda.shortName}** directly or submit an enquiry on our Contact page.`,
      actions: dedupeActions(
        [
          ...topHits.map((h) => h.action),
          ...founderWaActions(`Hello (${brandName}), I have a question: ${input}`),
        ],
        5,
      ),
      suggestions: [
        "What services do you offer?",
        "Tell me about the founders",
        "How do I get a written quote?",
      ],
      topics: ["knowledge-search"],
    };
  }

  // ── 6. Helpful honest fallback ──
  return {
    reply:
      `Thank you for your question! I answer directly from the **live public information published by ${brandName}** (I don't guess facts, search external websites, or access private records).\n\n` +
      `I don't yet have an exact published answer for *"${input.length > 90 ? `${input.slice(0, 87)}…` : input}"*. You can reach either co-founder directly for a personal response — or send a tracked online enquiry at \`/contact\`:\n` +
      `• **${pardon.name}** _(${pardon.role})_: \`${pardon.phone}\` · \`${pardon.email}\`\n` +
      `• **${tatenda.name}** _(${tatenda.role})_: \`${tatenda.phone}\` · \`${tatenda.email}\`\n\n` +
      `Or choose one of the quick topics below!`,
    actions: dedupeActions(
      [
        ...founderWaActions(`Hello (${brandName}), I have a question: ${input}`),
        { label: "Send Online Enquiry", href: "/contact", tone: "primary" },
        { label: "Browse Services", href: "/services", tone: "neutral" },
        { label: "FAQs & Help", href: "/faq", tone: "neutral" },
      ],
      5,
    ),
    suggestions: STARTER_SUGGESTIONS.slice(0, 4),
    topics: ["fallback"],
  };
}
