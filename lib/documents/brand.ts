export type PaymentChannel = {
  id: string;
  name: string;
  category: "bank" | "mobile";
  currency: string;
  account: string;
  subtitle: string;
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
};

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
};

export function documentBrandFromConfig(c: {
  business?: Record<string, any>;
  payments?: Record<string, any>;
}): DocumentBrand {
  const b = c.business || {};
  const p = c.payments || {};
  const rawName = String(b.name || "").trim() || defaultDocumentBrand.name;
  const rawLegal = String(b.legal_name || "").trim();
  const legalName =
    !rawLegal || rawLegal.toLowerCase() === "the partnership" ? rawName : rawLegal;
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
  };
}
