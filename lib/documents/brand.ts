export type PaymentChannel = {
  id: string;
  name: string;
  category: "bank" | "mobile";
  currency: string;
  account: string;
  subtitle: string;
};

export type FounderImage = {
  url: string;
  caption?: string;
};

export type FounderVideo = {
  url: string;
  title?: string;
};

export type FounderCustomLink = {
  label: string;
  url: string;
};

export type FounderContact = {
  key: "pardon" | "tatenda";
  name: string;
  shortName: string;
  role: string;
  bio: string;
  email: string;
  phone: string;
  phoneHref: string;
  whatsapp: string;
  whatsappUrl: string;
  photoUrl: string;
  videoUrl: string;
  gallery: FounderImage[];
  videos: FounderVideo[];
  linkedin: string;
  facebook: string;
  instagram: string;
  x: string;
  tiktok: string;
  youtube: string;
  github: string;
  website: string;
  links: FounderCustomLink[];
};

export type DocumentBrand = {
  name: string;
  legalName: string;
  tagline: string;
  address: string;
  email: string;
  phone: string;
  whatsapp: string;
  canonicalUrl: string;
  currencies: string;
  paymentHeadline: string;
  paymentIntro: string;
  paymentInstructions: string;
  accountHolderNote: string;
  otherMethods: string;
  paymentChannels: PaymentChannel[];
  contacts: FounderContact[];
};

export function safeHttpUrl(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  return "";
}

export function normalizeSocialUrl(
  platform: "linkedin" | "facebook" | "instagram" | "x" | "tiktok" | "youtube" | "github" | "website",
  raw: unknown,
): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  const handle = s.replace(/^@+/, "").trim();
  if (!handle) return "";
  switch (platform) {
    case "instagram":
      return `https://www.instagram.com/${encodeURIComponent(handle)}`;
    case "x":
      return `https://x.com/${encodeURIComponent(handle)}`;
    case "tiktok":
      return `https://www.tiktok.com/@${encodeURIComponent(handle)}`;
    case "youtube":
      return `https://www.youtube.com/@${encodeURIComponent(handle)}`;
    case "github":
      return `https://github.com/${encodeURIComponent(handle)}`;
    case "linkedin":
      return `https://www.linkedin.com/in/${encodeURIComponent(handle)}`;
    case "facebook":
      return `https://www.facebook.com/${encodeURIComponent(handle)}`;
    case "website":
      return /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(s) ? `https://${s}` : "";
  }
}

export function parseArrayField<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === "string" && raw.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function toVideoEmbed(
  url: string,
): { kind: "native"; src: string } | { kind: "iframe"; src: string } | { kind: "link"; src: string } {
  const clean = safeHttpUrl(url);
  if (!clean) return { kind: "link", src: "" };
  try {
    const u = new URL(clean);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    // YouTube watch / shorts / youtu.be / embed
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (u.pathname === "/watch" && u.searchParams.get("v")) {
        return {
          kind: "iframe",
          src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.searchParams.get("v")!)}`,
        };
      }
      const m = u.pathname.match(/^\/(shorts|embed)\/([A-Za-z0-9_-]{6,})/);
      if (m) {
        return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${m[2]}` };
      }
    }
    if (host === "youtu.be") {
      const id = u.pathname.replace(/^\//, "").split("/")[0];
      if (/^[A-Za-z0-9_-]{6,}$/.test(id)) {
        return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${id}` };
      }
    }
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const m = u.pathname.match(/(\d{6,})/);
      if (m) {
        return { kind: "iframe", src: `https://player.vimeo.com/video/${m[1]}` };
      }
    }
    if (/\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i.test(u.pathname) || u.pathname.includes("/storage/v1/object/public/")) {
      return { kind: "native", src: clean };
    }
  } catch {
    // fall through
  }
  return { kind: "link", src: clean };
}

export function whatsappHrefFor(digits: string, message?: string): string {
  const clean = String(digits || "").replace(/\D/g, "");
  if (!clean) return "";
  return message
    ? `https://wa.me/${clean}?text=${encodeURIComponent(message)}`
    : `https://wa.me/${clean}`;
}

export function buildFounderContacts(
  founders?: Record<string, any>,
  business?: Record<string, any>,
): FounderContact[] {
  const f = founders || {};
  const b = business || {};
  const greeting = (name: string) =>
    `Hello ${name} (ACADEMIC SUPPORT PLATFORM), I would like academic support assistance.`;

  const parseFounder = (
    key: "pardon" | "tatenda",
    fallback: { name: string; role: string; email: string; phone: string; whatsapp: string },
  ): FounderContact => {
    const name = String(f[`${key}_name`] || fallback.name).trim() || fallback.name;
    const phone = String(f[`${key}_phone`] || fallback.phone).trim();
    const wa = String(f[`${key}_whatsapp`] || fallback.whatsapp || phone).replace(/\D/g, "");
    const email = String(f[`${key}_email`] || fallback.email).trim();

    const gallery = parseArrayField<any>(f[`${key}_gallery`])
      .map((item) => ({
        url: safeHttpUrl(typeof item === "string" ? item : item?.url),
        caption: typeof item === "object" && item?.caption ? String(item.caption).trim() : "",
      }))
      .filter((x) => x.url);

    const videoUrl = safeHttpUrl(f[`${key}_video_url`]);
    const videosList = parseArrayField<any>(f[`${key}_videos`])
      .map((item) => ({
        url: safeHttpUrl(typeof item === "string" ? item : item?.url),
        title: typeof item === "object" && item?.title ? String(item.title).trim() : "",
      }))
      .filter((x) => x.url);

    const allVideos: FounderVideo[] =
      videoUrl && !videosList.some((v) => v.url === videoUrl)
        ? [{ url: videoUrl, title: `Introduction — ${name}` }, ...videosList]
        : videosList;

    const links = parseArrayField<any>(f[`${key}_links`])
      .map((item) => ({
        label: String(item?.label || "").trim(),
        url: normalizeSocialUrl("website", item?.url) || safeHttpUrl(item?.url),
      }))
      .filter((x) => x.label && x.url);

    return {
      key,
      name,
      shortName: name.split(/\s+/)[0] || (key === "pardon" ? "Pardon" : "Tatenda"),
      role: String(f[`${key}_role`] || fallback.role).trim(),
      bio: String(f[`${key}_bio`] || "").trim(),
      email,
      phone,
      phoneHref: phone.replace(/[^\d+]/g, ""),
      whatsapp: wa,
      whatsappUrl: whatsappHrefFor(wa, greeting(name)),
      photoUrl: safeHttpUrl(f[`${key}_photo_url`]),
      videoUrl,
      gallery,
      videos: allVideos,
      linkedin: normalizeSocialUrl("linkedin", f[`${key}_linkedin`]),
      facebook: normalizeSocialUrl("facebook", f[`${key}_facebook`]),
      instagram: normalizeSocialUrl("instagram", f[`${key}_instagram`]),
      x: normalizeSocialUrl("x", f[`${key}_x`]),
      tiktok: normalizeSocialUrl("tiktok", f[`${key}_tiktok`]),
      youtube: normalizeSocialUrl("youtube", f[`${key}_youtube`]),
      github: normalizeSocialUrl("github", f[`${key}_github`]),
      website: normalizeSocialUrl("website", f[`${key}_website`]),
      links,
    };
  };

  return [
    parseFounder("pardon", {
      name: "Pardon Shumba",
      role: "Co-Founder — Social Work & Development",
      email: String(b.public_email || "pardonshumba2021@gmail.com").trim(),
      phone: String(b.phone || "+263 787 700 388").trim(),
      whatsapp: String(b.whatsapp || "263787700388").replace(/\D/g, ""),
    }),
    parseFounder("tatenda", {
      name: "Tatenda Makuvaza",
      role: "Co-Founder — Forensic Accounting & Data Analysis",
      email: "tatendamakuvaza3@gmail.com",
      phone: "+263 782 514 255",
      whatsapp: "263782514255",
    }),
  ];
}

export function founderSocialEntries(f: FounderContact) {
  return [
    { id: "linkedin", label: "LinkedIn", url: f.linkedin },
    { id: "facebook", label: "Facebook", url: f.facebook },
    { id: "instagram", label: "Instagram", url: f.instagram },
    { id: "x", label: "X / Twitter", url: f.x },
    { id: "tiktok", label: "TikTok", url: f.tiktok },
    { id: "youtube", label: "YouTube", url: f.youtube },
    { id: "github", label: "GitHub", url: f.github },
    { id: "website", label: "Website / Portfolio", url: f.website },
  ].filter((x) => Boolean(x.url));
}

export function uniqueEmails(contacts: FounderContact[], fallbackEmail?: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [fallbackEmail || "", ...contacts.map((c) => c.email)]) {
    const clean = raw.trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
    }
  }
  return out;
}

export function uniquePhones(contacts: FounderContact[], fallbackPhone?: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [fallbackPhone || "", ...contacts.map((c) => c.phone)]) {
    const clean = raw.trim();
    const digits = clean.replace(/\D/g, "");
    if (clean && digits && !seen.has(digits)) {
      seen.add(digits);
      out.push(clean);
    }
  }
  return out;
}

export function buildPaymentChannels(payments?: Record<string, any>): PaymentChannel[] {
  const p = payments || {};
  return [
    {
      id: "posb-usd",
      name: "POSB Bank Transfer (USD)",
      category: "bank",
      currency: "USD",
      account: String(p.posb_usd_account || "").trim(),
      subtitle: "Direct USD bank deposit or electronic transfer",
    },
    {
      id: "posb-zwg",
      name: "POSB Bank Transfer (ZWG / ZiG)",
      category: "bank",
      currency: "ZWG / ZiG",
      account: String(p.posb_zwg_account || "").trim(),
      subtitle: "Local Zimbabwe Gold (ZiG) bank deposit or transfer",
    },
    {
      id: "ecocash",
      name: "EcoCash",
      category: "mobile",
      currency: "USD / ZWG",
      account: String(p.ecocash_account || "").trim(),
      subtitle: "Fast mobile money transfer with reference confirmation",
    },
    {
      id: "innbucks",
      name: "InnBucks",
      category: "mobile",
      currency: "USD / ZWG",
      account: String(p.innbucks_account || "").trim(),
      subtitle: "Instant wallet transfer across Zimbabwe",
    },
    {
      id: "onemoney",
      name: "OneMoney",
      category: "mobile",
      currency: "USD / ZWG",
      account: String(p.onemoney_account || "").trim(),
      subtitle: "NetOne mobile wallet payment with reference number",
    },
  ];
}

export const defaultDocumentBrand: DocumentBrand = {
  name: "ACADEMIC SUPPORT PLATFORM",
  legalName: "Academic Support Platform",
  tagline: "Learn with confidence. Study with integrity.",
  address: "55 Beeston Avenue, Mandara Harare Zimbabwe",
  email: "",
  phone: "",
  whatsapp: "",
  canonicalUrl: "",
  currencies: "USD, ZWG (ZiG), ZAR, EUR, GBP",
  paymentHeadline: "Accepted payment methods",
  paymentIntro:
    "Payments are accepted via manual reference after you receive a written quote and official invoice. Use your invoice number as your payment reference, then share proof of payment via WhatsApp or email for verification.",
  paymentInstructions:
    "Request a written quote first. Never share your PIN, password, OTP, or full card number with anyone.",
  accountHolderNote:
    "Verify exact account name and number on your issued invoice before sending funds.",
  otherMethods:
    "International bank transfers and other approved arrangements can be quoted on request.",
  paymentChannels: buildPaymentChannels(),
  contacts: buildFounderContacts(),
};

export function documentBrandFromConfig(c: {
  business?: Record<string, any>;
  payments?: Record<string, any>;
  founders?: Record<string, any>;
}): DocumentBrand {
  const b = c.business || {};
  const p = c.payments || {};
  const f = c.founders || {};
  const rawName = String(b.name || "").trim() || defaultDocumentBrand.name;
  const rawLegal = String(b.legal_name || "").trim();
  const legalName =
    !rawLegal || rawLegal.toLowerCase() === "the partnership" ? rawName : rawLegal;
  const contacts = buildFounderContacts(f, b);
  return {
    name: rawName,
    legalName,
    tagline: defaultDocumentBrand.tagline,
    address: String(b.address ?? defaultDocumentBrand.address).trim(),
    email: String(b.public_email || "").trim(),
    phone: String(b.phone || "").trim(),
    whatsapp: String(b.whatsapp || "").replace(/\D/g, ""),
    canonicalUrl: String(b.canonical_url || "").trim(),
    currencies: String(p.currencies || defaultDocumentBrand.currencies).trim(),
    paymentHeadline: String(p.headline || defaultDocumentBrand.paymentHeadline).trim(),
    paymentIntro: String(p.intro || defaultDocumentBrand.paymentIntro).trim(),
    paymentInstructions: String(p.instructions || defaultDocumentBrand.paymentInstructions).trim(),
    accountHolderNote: String(
      p.account_holder_note || defaultDocumentBrand.accountHolderNote,
    ).trim(),
    otherMethods: String(p.other_methods || "").trim(),
    paymentChannels: buildPaymentChannels(p),
    contacts,
  };
}
