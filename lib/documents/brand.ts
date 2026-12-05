export type PaymentChannel = {
  id: string;
  name: string;
  category: "bank" | "mobile";
  currency: string;
  account: string;
  subtitle: string;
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
  linkedin: string;
  facebook: string;
  tiktok: string;
};

export type DocumentBrand = {
  name: string;
  legalName: string;
  tagline: string;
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

function safeHttpUrl(raw: unknown): string {
  const s = String(raw || "").trim();
  return /^https?:\/\//i.test(s) ? s : "";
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

  const pardonName = String(f.pardon_name || "Pardon Shumba").trim() || "Pardon Shumba";
  const pardonPhone = String(f.pardon_phone || b.phone || "+263 787 700 388").trim();
  const pardonWa = String(f.pardon_whatsapp || b.whatsapp || pardonPhone).replace(/\D/g, "");
  const pardonEmail = String(f.pardon_email || b.public_email || "pardonshumba2021@gmail.com").trim();

  const tatendaName = String(f.tatenda_name || "Tatenda Makuvaza").trim() || "Tatenda Makuvaza";
  const tatendaPhone = String(f.tatenda_phone || "+263 782 514 255").trim();
  const tatendaWa = String(f.tatenda_whatsapp || tatendaPhone).replace(/\D/g, "");
  const tatendaEmail = String(f.tatenda_email || "tatendamakuvaza3@gmail.com").trim();

  return [
    {
      key: "pardon",
      name: pardonName,
      shortName: pardonName.split(/\s+/)[0] || "Pardon",
      role: String(f.pardon_role || "Co-Founder — Social Work & Development").trim(),
      bio: String(f.pardon_bio || "").trim(),
      email: pardonEmail,
      phone: pardonPhone,
      phoneHref: pardonPhone.replace(/[^\d+]/g, ""),
      whatsapp: pardonWa,
      whatsappUrl: whatsappHrefFor(pardonWa, greeting(pardonName)),
      linkedin: safeHttpUrl(f.pardon_linkedin),
      facebook: safeHttpUrl(f.pardon_facebook),
      tiktok: "",
    },
    {
      key: "tatenda",
      name: tatendaName,
      shortName: tatendaName.split(/\s+/)[0] || "Tatenda",
      role: String(f.tatenda_role || "Co-Founder — Forensic Accounting & Data Analysis").trim(),
      bio: String(f.tatenda_bio || "").trim(),
      email: tatendaEmail,
      phone: tatendaPhone,
      phoneHref: tatendaPhone.replace(/[^\d+]/g, ""),
      whatsapp: tatendaWa,
      whatsappUrl: whatsappHrefFor(tatendaWa, greeting(tatendaName)),
      linkedin: safeHttpUrl(f.tatenda_linkedin),
      facebook: safeHttpUrl(f.tatenda_facebook),
      tiktok: safeHttpUrl(f.tatenda_tiktok),
    },
  ];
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
