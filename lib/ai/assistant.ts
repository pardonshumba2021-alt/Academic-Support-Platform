import {
  buildFounderContacts,
  buildPaymentChannels,
  founderSocialEntries,
  uniqueEmails,
  whatsappHrefFor,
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
  price_label?: string | null;
};

export type AssistantFaq = {
  question: string;
  answer: string;
  category?: string | null;
};

export type AssistantContext = {
  business: Record<string, any>;
  homepage: Record<string, any>;
  service_page: Record<string, any>;
  founders: Record<string, any>;
  commercial: Record<string, any>;
  payments: Record<string, any>;
  services: AssistantService[];
  faqs: AssistantFaq[];
  testimonialCount: number;
};

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "can", "could", "do", "does",
  "for", "from", "get", "have", "help", "how", "i", "in", "is", "it", "me", "my", "need",
  "of", "on", "or", "our", "please", "tell", "that", "the", "their", "them", "this", "to",
  "us", "want", "we", "what", "when", "where", "which", "who", "will", "with", "would", "you", "your",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s/-]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function hasAny(text: string, patterns: (string | RegExp)[]): boolean {
  return patterns.some((p) => (typeof p === "string" ? text.includes(p) : p.test(text)));
}

export const STARTER_SUGGESTIONS = [
  "What services do you offer?",
  "What payment methods do you accept?",
  "How can I contact the founders?",
  "How do I get a quote?",
  "Tell me about the founders",
  "What is your academic integrity policy?",
];

export function generateAssistantReply(
  rawMessage: string,
  ctx: AssistantContext,
): AssistantResponse {
  const input = String(rawMessage || "").trim().slice(0, 600);
  const lower = input.toLowerCase();
  const tokens = tokenize(input);

  const brandName = String(ctx.business?.name || "ACADEMIC SUPPORT PLATFORM").trim();
  const contacts = buildFounderContacts(ctx.founders, ctx.business);
  const pardon = contacts[0];
  const tatenda = contacts[1];
  const channels = buildPaymentChannels(ctx.payments);
  const emails = uniqueEmails(contacts, ctx.business?.public_email);

  const founderWaActions = (msg?: string): AssistantAction[] =>
    contacts
      .filter((c) => c.whatsapp)
      .map((c) => ({
        label: `WhatsApp ${c.shortName}`,
        href: whatsappHrefFor(
          c.whatsapp,
          msg || `Hello ${c.name} (${brandName}), I chatted with the website assistant and would like help.`,
        ),
        external: true,
        tone: "whatsapp" as const,
      }));

  // Deduplicate active services by normalized title
  const uniqueServices: AssistantService[] = [];
  const seenTitles = new Set<string>();
  for (const s of ctx.services || []) {
    const k = String(s.title || "").trim().toLowerCase();
    if (k && !seenTitles.has(k)) {
      seenTitles.add(k);
      uniqueServices.push(s);
    }
  }

  if (!input) {
    return {
      reply: `Hello! I'm the built-in assistant for ${brandName}. I can tell you about our services, pricing & written quotes, accepted payment methods, how to reach Pardon Shumba or Tatenda Makuvaza, and our academic integrity standards. What would you like to ask?`,
      actions: [
        { label: "Browse Services", href: "/services", tone: "primary" },
        { label: "Payment Methods", href: "/payments", tone: "neutral" },
        { label: "Contact Founders", href: "/contact", tone: "neutral" },
      ],
      suggestions: STARTER_SUGGESTIONS.slice(0, 4),
    };
  }

  // 1. Academic integrity / ghostwriting boundary (highest priority!)
  if (
    hasAny(lower, [
      /\bwrite my (assignment|essay|dissertation|thesis|paper|project|exam|coursework|homework)\b/,
      /\bdo my (assignment|homework|exam|test|quiz|essay|project)\b/,
      /\bcomplete my (assignment|exam|dissertation|test)\b/,
      "ghostwrit",
      "cheat",
      "bypass turnitin",
      "evade turnitin",
      "beat ai detector",
      "hide ai",
      "humanize to bypass",
      "fabricate data",
      "fake citation",
      "fake reference",
    ])
  ) {
    return {
      reply:
        `At ${brandName}, we protect your academic integrity and support **student-authored work only**. I cannot write assessed submissions for you, take tests, fabricate data or citations, or help evade similarity/AI detectors.\n\n` +
        `Here is how we **can** help you legitimately:\n` +
        `• Topic formulation & research proposal guidance\n` +
        `• 1-on-1 tutoring & module coaching\n` +
        `• Methodology & statistics/data analysis instruction (SPSS, STATA, Python, SQL, Excel)\n` +
        `• Proofreading, structure feedback & academic writing skills\n` +
        `• Citation & referencing coaching (APA, Harvard, MLA, Chicago)\n\n` +
        `Would you like to book coaching or discuss your learning goals with one of our co-founders?`,
      actions: [
        { label: "Integrity Policy", href: "/integrity-policy", tone: "neutral" },
        { label: "Browse Services", href: "/services", tone: "primary" },
        ...founderWaActions(`Hello (${brandName}), I would like legitimate tutoring / research guidance on my coursework.`),
      ],
      suggestions: [
        "What services do you offer?",
        "How do I get a quote?",
        "How can I contact the founders?",
      ],
    };
  }

  // 2. Plagiarism / similarity checker
  if (hasAny(lower, ["plagiarism", "similarity", "turnitin", "copyleaks", "ai detector"])) {
    return {
      reply:
        `Our automated **Plagiarism / Similarity Checker** is currently **disabled** pending licensing and legal review. We never scrape or reverse-engineer Turnitin, Copyleaks, or other tools.\n\n` +
        `Remember: similarity scores alone do **not** determine plagiarism. Instead, we offer **manual guidance**:\n` +
        `• Citation & referencing guidance (Harvard, APA, MLA, Chicago)\n` +
        `• Paraphrasing & synthesis coaching in your own words\n` +
        `• Draft clarity and structure feedback\n` +
        `• Academic integrity coaching`,
      actions: [
        { label: "Plagiarism Checker Info", href: "/plagiarism-checker", tone: "primary" },
        { label: "Citation Guidance", href: "/services", tone: "neutral" },
        ...founderWaActions(),
      ],
      suggestions: [
        "What is your academic integrity policy?",
        "How do I get a quote?",
        "What services do you offer?",
      ],
    };
  }

  // 3. Payment methods / EcoCash / InnBucks / OneMoney / POSB / proof of payment
  if (
    hasAny(lower, [
      "pay",
      "payment",
      "ecocash",
      "innbucks",
      "onemoney",
      "posb",
      "bank",
      "transfer",
      "zig",
      "zwg",
      "zwl",
      "currency",
      "currencies",
      "paypal",
      "card",
      "visa",
      "mastercard",
      "proof of payment",
      "receipt",
      "account number",
    ])
  ) {
    const channelLines = channels.map((ch) =>
      ch.account
        ? `• **${ch.name}** (${ch.currency}): \`${ch.account}\``
        : `• **${ch.name}** (${ch.currency}) — exact account details confirmed on your issued written invoice`,
    );
    const currencies = String(ctx.payments?.currencies || "USD, ZWG (ZiG), ZAR, EUR, GBP");
    const other = String(ctx.payments?.other_methods || "").trim();
    return {
      reply:
        `**Accepted Payment Methods (${brandName}):**\n` +
        `${channelLines.join("\n")}\n\n` +
        `**Accepted currencies:** ${currencies}\n` +
        `${other ? `${other}\n\n` : "\n"}` +
        `**How manual payment works:**\n` +
        `1. Request a written quote & receive your official invoice.\n` +
        `2. Pay through your preferred channel using your **invoice number** as the payment reference.\n` +
        `3. Send proof of payment via WhatsApp or email to ${pardon.shortName} or ${tatenda.shortName} for manual verification and an official branded PDF receipt.\n\n` +
        `⚠️ **Security note:** Never share your PIN, OTP, password, or full card number with anyone. Automated online card checkout is disabled.`,
      actions: [
        { label: "View Payment Methods", href: "/payments", tone: "primary" },
        ...founderWaActions(
          `Hello (${brandName}), I would like to confirm payment details / share proof of payment for my invoice.`,
        ),
      ],
      suggestions: [
        "How do I get a quote?",
        "What are your refund and deposit rules?",
        "How can I contact the founders?",
      ],
    };
  }

  // 4. Contact details / specific founder lookup (Pardon / Tatenda)
  if (
    hasAny(lower, [
      "contact",
      "phone",
      "call",
      "number",
      "whatsapp",
      "email",
      "reach",
      "talk to",
      "speak to",
      "human",
      "agent",
      "message",
      "support",
      "social",
      "linkedin",
      "facebook",
      "tiktok",
      "instagram",
    ])
  ) {
    const founderBlocks = contacts.map((f) => {
      const socials = founderSocialEntries(f);
      const socialNote = socials.length
        ? `\n  Profiles: ${socials.map((s) => s.label).join(", ")}`
        : "";
      return `• **${f.name}** (${f.role})\n  Email: ${f.email}\n  Phone / WhatsApp: ${f.phone}${socialNote}`;
    });
    const mailBoth =
      emails.length > 1
        ? `mailto:${emails.map((e) => encodeURIComponent(e)).join(",")}?subject=${encodeURIComponent(`Enquiry — ${brandName}`)}`
        : emails[0]
          ? `mailto:${encodeURIComponent(emails[0])}`
          : "";
    const actions: AssistantAction[] = [
      ...founderWaActions(),
      { label: "Open Contact Page", href: "/contact", tone: "primary" },
    ];
    if (mailBoth) {
      actions.push({ label: "Email Both Founders", href: mailBoth, external: true, tone: "neutral" });
    }
      return {
        reply:
          `You can interact directly with **either of our co-founders**:\n\n` +
          `${founderBlocks.join("\n\n")}\n\n` +
          `${String(ctx.business?.address || "").trim() ? `**Business Address:** ${String(ctx.business.address).trim()}\n\n` : ""}` +
          `You can also tap the green **WhatsApp Us** button at the bottom-right corner on any page to pick ${pardon.shortName} or ${tatenda.shortName} instantly.`,
        actions,
      suggestions: [
        "Tell me about the founders",
        "How do I get a quote?",
        "What payment methods do you accept?",
      ],
    };
  }

  // 5. About the founders / biographies
  if (hasAny(lower, ["founder", "pardon", "tatenda", "shumba", "makuvaza", "who runs", "who owns", "about you", "team", "bio"])) {
    const blocks = contacts.map((f) => {
      const bioSnippet = f.bio
        ? f.bio.length > 220
          ? `${f.bio.slice(0, 220).trim()}…`
          : f.bio
        : `Available directly at ${f.email} / ${f.phone}.`;
      return `• **${f.name}** — ${f.role}\n  ${bioSnippet}`;
    });
    return {
      reply:
        `${brandName} is co-founded and run as a partnership by **${pardon.name}** and **${tatenda.name}**:\n\n` +
        `${blocks.join("\n\n")}\n\n` +
        `Visit our **Founders** page to read full biographies, watch videos, view photos, and explore all social media handles and essential links.`,
      actions: [
        { label: "Meet the Founders", href: "/founders", tone: "primary" },
        ...founderWaActions(),
        { label: "Contact Page", href: "/contact", tone: "neutral" },
      ],
      suggestions: [
        "What services do you offer?",
        "How can I contact the founders?",
        "What payment methods do you accept?",
      ],
    };
  }

  // 6. Specific service match (before generic service list!)
  if (uniqueServices.length > 0 && tokens.length > 0) {
    const scored = uniqueServices
      .map((s) => {
        const hay = `${s.title} ${s.category || ""} ${s.description || ""} ${s.learning_purpose || ""}`.toLowerCase();
        let score = 0;
        for (const t of tokens) {
          if (String(s.title).toLowerCase().includes(t)) score += 3;
          else if (String(s.category || "").toLowerCase().includes(t)) score += 2;
          else if (hay.includes(t)) score += 1;
        }
        return { s, score };
      })
      .filter((x) => x.score >= 3)
      .sort((a, b) => b.score - a.score);

    const isAskingQuoteOnly = hasAny(lower, ["how much", "quote", "price", "cost", "pricing", "fee", "discount", "deposit", "refund"]);
    if (scored.length > 0 && !hasAny(lower, ["all service", "what service", "list service", "services do you offer"])) {
      const top = scored.slice(0, 3);
      const details = top.map(({ s }) => {
        const desc = s.description ? `\n  ${String(s.description).slice(0, 180)}${String(s.description).length > 180 ? "…" : ""}` : "";
        const price = s.price_label ? `\n  Rate: ${s.price_label}` : "\n  Rate: Provided via written quote after reviewing your scope.";
        return `• **${s.title}**${s.category ? ` _(${s.category})_` : ""}${desc}${price}`;
      });
      const actions: AssistantAction[] = top.slice(0, 2).map(({ s }) => ({
        label: `View ${s.title.length > 26 ? `${s.title.slice(0, 24)}…` : s.title}`,
        href: `/services/${s.slug}`,
        tone: "primary" as const,
      }));
      actions.push(
        ...founderWaActions(
          `Hello (${brandName}), I would like a written quote for ${top[0].s.title}.`,
        ),
      );
      return {
        reply:
          `Yes — we offer support matching your enquiry:${isAskingQuoteOnly ? " (pricing is confirmed in a written quote based on your scope and timeline)" : ""}\n\n` +
          `${details.join("\n\n")}\n\n` +
          `To receive a written quote, share your **subject/topic, academic level, deadline, and what kind of guidance you need** with ${pardon.shortName} or ${tatenda.shortName}.`,
        actions,
        suggestions: [
          "What services do you offer?",
          "How do I get a quote?",
          "What payment methods do you accept?",
        ],
      };
    }
  }

  // 7. Generic services catalogue
  if (
    hasAny(lower, [
      "service",
      "offer",
      "what do you do",
      "catalogue",
      "catalog",
      "tutor",
      "research",
      "statistic",
      "spss",
      "stata",
      "python",
      "excel",
      "proofread",
      "edit",
      "citation",
      "referenc",
      "proposal",
      "o level",
      "a level",
      "o/a level",
      "study skill",
      "coaching",
    ])
  ) {
    const listText =
      uniqueServices.length > 0
        ? uniqueServices
            .slice(0, 12)
            .map(
              (s, idx) =>
                `${idx + 1}. **${s.title}**${s.price_label ? ` — ${s.price_label}` : ""}`,
            )
            .join("\n")
        : `We offer tutoring, research & methodology guidance, statistics/data analysis instruction, proofreading & editing, citation & referencing guidance, study skills, O/A Level projects, and proposal coaching.`;
    return {
      reply:
        `**Active Learning Support Services at ${brandName}:**\n${listText}\n\n` +
        `All support preserves your authorship — we guide, coach, and give feedback rather than writing assessed submissions.\n` +
        `Ask me about any specific service above or open our full catalogue!`,
      actions: [
        { label: "Open Service Catalogue", href: "/services", tone: "primary" },
        ...founderWaActions(`Hello (${brandName}), I would like help choosing a service and getting a written quote.`),
      ],
      suggestions: [
        "How do I get a quote?",
        "What payment methods do you accept?",
        "What is your academic integrity policy?",
      ],
    };
  }

  // 8. Pricing, quotes, deposits, refunds, revisions, turnaround (commercial terms)
  if (
    hasAny(lower, [
      "price",
      "pricing",
      "cost",
      "fee",
      "how much",
      "rate",
      "quote",
      "quotation",
      "invoice",
      "deposit",
      "refund",
      "revision",
      "turnaround",
      "deadline",
      "urgent",
      "how long",
      "validity",
      "term",
    ])
  ) {
    const validity = ctx.commercial?.quote_validity_days ?? 14;
    const depositRaw = String(ctx.commercial?.deposit_mode || "").trim();
    const deposit =
      depositRaw.toLowerCase() === "none"
        ? "No standard deposit requirement unless stated on your quote."
        : depositRaw || "Stated on your individual written quote.";
    const turnaround = String(ctx.commercial?.turnaround_rule || "Agreed in your written quote.");
    const refund = String(ctx.commercial?.refund_rule || "Confirmed in the written agreement.");
    const revision = String(ctx.commercial?.revision_rule || "Agreed in your written quote.");
    const pricingNote = String(
      ctx.homepage?.pricing_note || "A written quote is required before any engagement or payment.",
    );

    const quoteTemplate =
      `Hello (${brandName}), I would like to request a written quote.\n` +
      `• Subject / Module:\n• Academic Level:\n• Service Needed:\n• Target Deadline:\n• Brief Notes:`;

    return {
      reply:
        `**Pricing, Quotes & Commercial Terms:**\n` +
        `${pricingNote}\n\n` +
        `• **Quote validity:** ${validity} days (unless stated otherwise)\n` +
        `• **Deposits:** ${deposit}\n` +
        `• **Turnaround:** ${turnaround}\n` +
        `• **Revisions:** ${revision}\n` +
        `• **Refund review:** ${refund}\n\n` +
        `**To get a fast written quote**, send us:\n` +
        `1) Your subject/module  2) Academic level  3) Guidance needed  4) Target deadline.\n` +
        `Tap a WhatsApp button below for a pre-filled quote request!`,
      actions: [
        ...founderWaActions(quoteTemplate),
        { label: "Payments & Terms", href: "/payments", tone: "primary" },
        { label: "Contact Page", href: "/contact", tone: "neutral" },
      ],
      suggestions: [
        "What payment methods do you accept?",
        "What services do you offer?",
        "How does it work?",
      ],
    };
  }

  // 9. How it works / getting started / onboarding
  if (hasAny(lower, ["how it works", "how does it work", "process", "step", "get started", "start", "book", "order", "enquir"])) {
    const h = ctx.homepage || {};
    return {
      reply:
        `**${h.how_title || "How it works"} at ${brandName}:**\n` +
        `1. **${h.step1_title || "Discuss"}:** ${h.step1_body || "Tell us about your learning goals."}\n` +
        `2. **${h.step2_title || "Agree scope"}:** ${h.step2_body || "Confirm scope, timeline, and fees in a written quote."}\n` +
        `3. **${h.step3_title || "Learn"}:** ${h.step3_body || "Receive guided support while remaining the author of your work."}\n\n` +
        `You can create a student account to track requests and download branded PDF invoices, or message **${pardon.shortName}** or **${tatenda.shortName}** directly right now.`,
      actions: [
        { label: "Get Started / Register", href: "/register", tone: "primary" },
        { label: "Browse Services", href: "/services", tone: "neutral" },
        ...founderWaActions(),
      ],
      suggestions: [
        "How do I get a quote?",
        "What payment methods do you accept?",
        "How can I contact the founders?",
      ],
    };
  }

  // 10. Downloads / PDF / CSV / Excel / branded receipts
  if (hasAny(lower, ["download", "print", "pdf", "csv", "excel", "share", "logo"])) {
    return {
      reply:
        `Signed-in students can view, **print/save as PDF** (with our official ASP crest logo and payment methods), export **CSV / Excel**, and share their invoices and learning requests via **Email** or **WhatsApp** from the Student Dashboard.\n\n` +
        `Official branded receipts are issued after manual payment verification.`,
      actions: [
        { label: "Student Login", href: "/login", tone: "primary" },
        { label: "Payment Methods", href: "/payments", tone: "neutral" },
      ],
      suggestions: [
        "How do I log in or register?",
        "What payment methods do you accept?",
      ],
    };
  }

  // 11. Login / register / password reset / dashboard
  if (hasAny(lower, ["login", "log in", "sign in", "register", "sign up", "account", "password", "forgot", "dashboard", "portal"])) {
    return {
      reply:
        `**Account & Portal Links:**\n` +
        `• **New students:** Register at \`/register\` to submit and track requests.\n` +
        `• **Returning students, tutors & finance staff:** Sign in at \`/login\`.\n` +
        `• **Forgot password?** Request a reset link at \`/forgot-password\`.\n` +
        `• **Founders / Owners:** Sign in at \`/founder-login\`.`,
      actions: [
        { label: "Sign In", href: "/login", tone: "primary" },
        { label: "Register", href: "/register", tone: "neutral" },
        { label: "Reset Password", href: "/forgot-password", tone: "neutral" },
      ],
      suggestions: [
        "How does it work?",
        "How can I contact the founders?",
      ],
    };
  }

  // 12. Academic integrity policy / privacy / terms / policies
  if (hasAny(lower, ["integrity", "policy", "policies", "privacy", "gdpr", "data", "safe", "legal", "accessibility", "ethic"])) {
    return {
      reply:
        `**Policies & Governance at ${brandName}:**\n` +
        `We maintain dedicated public pages for our **Academic Integrity Policy**, **Privacy Notice**, **Terms**, and **Accessibility Statement**. This built-in assistant only uses public platform information and does **not** send your personal data to external third-party AI vendors.\n\n` +
        `If a policy is still pending publication, please contact ${emails.join(" or ") || "our founders"} before sharing personal information.`,
      actions: [
        { label: "Integrity Policy", href: "/integrity-policy", tone: "primary" },
        { label: "Privacy Notice", href: "/privacy", tone: "neutral" },
        { label: "Terms", href: "/terms", tone: "neutral" },
      ],
      suggestions: [
        "What services do you offer?",
        "How can I contact the founders?",
      ],
    };
  }

  // 13. Address / languages / location / international students / hours
  if (hasAny(lower, ["address", "office", "physical", "visit", "beeston", "mandara", "zimbabwe", "harare", "country", "countries", "international", "global", "worldwide", "online", "remote", "location", "where are you", "language", "shona", "swahili", "kiswahili", "chinese", "english", "hours", "open", "time"])) {
    const markets = String(ctx.business?.target_markets || "Contact the partnership for current availability.");
    const address = String(ctx.business?.address || "").trim();
    return {
      reply:
        `**Address, Location, Availability & Languages:**\n` +
        `${address ? `• **Business address:** ${address}\n` : ""}` +
        `• **Availability:** ${markets}\n` +
        `• **Delivery:** Online learning support with flexible scheduling — let us know your time zone when requesting a quote.\n` +
        `• **Service language:** English (reach out to ask about additional language support).\n` +
        `• **Currencies:** ${ctx.payments?.currencies || "USD, ZWG (ZiG), ZAR, EUR, GBP"}.`,
      actions: [
        { label: "Contact Founders", href: "/contact", tone: "primary" },
        ...founderWaActions(),
      ],
      suggestions: [
        "What payment methods do you accept?",
        "What services do you offer?",
      ],
    };
  }

  // 14. Testimonials / resources / FAQs
  if (hasAny(lower, ["testimonial", "review", "feedback", "rating", "resource", "guide", "faq", "question"])) {
    return {
      reply:
        `You can explore our public **FAQs & Help**, **Study Resources**, and **Student Testimonials**${ctx.testimonialCount > 0 ? ` (${ctx.testimonialCount} published)` : " (published only with verified student consent — we never use fake reviews)"}.`,
      actions: [
        { label: "FAQs & Help", href: "/faq", tone: "primary" },
        { label: "Resources", href: "/resources", tone: "neutral" },
        { label: "Testimonials", href: "/testimonials", tone: "neutral" },
      ],
      suggestions: [
        "What services do you offer?",
        "Tell me about the founders",
      ],
    };
  }

  // 15. Search active published FAQs from Supabase
  if ((ctx.faqs || []).length > 0 && tokens.length > 0) {
    const bestFaq = ctx.faqs
      .map((f) => {
        const hay = `${f.question} ${f.answer}`.toLowerCase();
        const score = tokens.reduce(
          (acc, t) => acc + (f.question.toLowerCase().includes(t) ? 3 : hay.includes(t) ? 1 : 0),
          0,
        );
        return { f, score };
      })
      .filter((x) => x.score >= 3)
      .sort((a, b) => b.score - a.score)[0];

    if (bestFaq) {
      return {
        reply: `**From our FAQs — ${bestFaq.f.question}**\n\n${bestFaq.f.answer}`,
        actions: [
          { label: "All FAQs", href: "/faq", tone: "neutral" },
          ...founderWaActions(),
        ],
        suggestions: [
          "What services do you offer?",
          "How do I get a quote?",
          "How can I contact the founders?",
        ],
      };
    }
  }

  // 16. Greetings / thanks / goodbye
  if (hasAny(lower, [/\b(hello|hi|hey|hie|good morning|good afternoon|good evening|mhoro|makadii|salibonani|greetings)\b/])) {
    return {
      reply:
        `Hello! 👋 Welcome to **${brandName}** — *Learn with confidence. Study with integrity.*\n\n` +
        `I'm your built-in platform assistant. I can answer questions on our behalf about:\n` +
        `• **Services** (${uniqueServices.length > 0 ? `${uniqueServices.length} active options` : "tutoring, research, data analysis & editing"})\n` +
        `• **Quotes, pricing & commercial terms**\n` +
        `• **Payment methods** (POSB USD/ZWG, EcoCash, InnBucks, OneMoney)\n` +
        `• **Direct contacts** for co-founders **${pardon.name}** & **${tatenda.name}**\n` +
        `• **Academic integrity & policies**\n\n` +
        `How can I help you today?`,
      actions: [
        { label: "Browse Services", href: "/services", tone: "primary" },
        { label: "Payment Methods", href: "/payments", tone: "neutral" },
        { label: "Contact Founders", href: "/contact", tone: "neutral" },
      ],
      suggestions: STARTER_SUGGESTIONS.slice(0, 4),
    };
  }

  if (hasAny(lower, [/\b(thank|thanks|tatenda|mazvita|siyabonga|appreciate|cheers|bye|goodbye)\b/])) {
    return {
      reply:
        `You're very welcome! If you're ready to get started or have a detailed enquiry, feel free to message **${pardon.name}** or **${tatenda.name}** directly anytime. Wishing you every success in your studies!`,
      actions: [
        ...founderWaActions(),
        { label: "Contact Page", href: "/contact", tone: "neutral" },
      ],
      suggestions: ["What services do you offer?", "What payment methods do you accept?"],
    };
  }

  // 17. Helpful fallback pointing to topics & direct founder contact
  return {
    reply:
      `Thank you for your message! I'm the built-in assistant for **${brandName}** and answer questions based on our published public information (I don't access private records or external websites).\n\n` +
      `I may not have an exact published answer for *"${input.length > 80 ? `${input.slice(0, 77)}…` : input}"*, so I recommend messaging one of our co-founders directly — they'll be happy to help personally:\n` +
      `• **${pardon.name}:** ${pardon.phone} · ${pardon.email}\n` +
      `• **${tatenda.name}:** ${tatenda.phone} · ${tatenda.email}\n\n` +
      `Or tap one of the quick topics below!`,
    actions: [
      ...founderWaActions(`Hello (${brandName}), I have a question: ${input}`),
      { label: "Contact Page", href: "/contact", tone: "primary" },
      { label: "FAQs & Help", href: "/faq", tone: "neutral" },
    ],
    suggestions: STARTER_SUGGESTIONS.slice(0, 4),
  };
}
