export type Field = {
  key: string;
  label: string;
  type?: "text" | "email" | "url" | "number" | "date" | "textarea" | "select" | "checkbox" | "account";
  required?: boolean;
  options?: string[];
  min?: number;
  max?: number;
  help?: string;
};

export type ModuleDef = {
  title: string;
  description: string;
  table: string;
  permission: string;
  fields: Field[];
  columns: string[];
  detailColumns?: string[];
  create: boolean;
  policy?: boolean;
};

const text = (key: string, label: string, required = false, help?: string): Field => ({
  key,
  label,
  required,
  ...(help ? { help } : {}),
});
const textarea = (key: string, label: string, required = false): Field => ({
  key,
  label,
  type: "textarea",
  required,
});
const checkbox = (key: string, label: string): Field => ({ key, label, type: "checkbox" });
const selectField = (key: string, label: string, options: string[], required = true): Field => ({
  key,
  label,
  type: "select",
  required,
  options,
});
const status = (options: string[]): Field => selectField("status", "Status", options, true);

export const modules: Record<string, ModuleDef> = {
  services: {
    title: "Service catalogue",
    description: "Edit service descriptions and public availability.",
    table: "services",
    permission: "services",
    create: true,
    fields: [
      text("slug", "URL slug", true),
      text("title", "Title", true),
      text("category", "Category", true),
      textarea("description", "Description"),
      textarea("learning_purpose", "Learning purpose", true),
      textarea("inclusions", "Inclusions", true),
      textarea("exclusions", "Exclusions", true),
      text("format", "Format"),
      text("prerequisites", "Prerequisites"),
      text("turnaround_placeholder", "Turnaround"),
      text("price_placeholder", "Price"),
      text("currency", "Currency"),
      checkbox("is_active", "Published"),
      { key: "sort_order", label: "Sort order", type: "number" },
    ],
    columns: ["title", "category", "is_active", "price_placeholder"],
  },
  policies: {
    title: "Policies",
    description: "Maintain dated policy documents; publish only reviewed text.",
    table: "policies",
    permission: "content",
    create: true,
    policy: true,
    fields: [
      text("type", "Policy type", true, "Use privacy, terms, or integrity for public legal pages."),
      text("version", "Version", true),
      text("title", "Title", true),
      textarea("content", "Policy text", true),
      { key: "effective_date", label: "Effective date", type: "date" },
      checkbox("is_active", "Published"),
    ],
    columns: ["type", "version", "title", "is_active"],
  },
  content: {
    title: "Public content",
    description: "Edit publication records with an explicit status.",
    table: "content_posts",
    permission: "content",
    create: true,
    fields: [
      text("slug", "URL slug", true),
      text("title", "Title", true),
      textarea("excerpt", "Summary"),
      textarea("body", "Content", true),
      status(["draft", "review", "approved", "published", "archived"]),
    ],
    columns: ["title", "slug", "status"],
  },
  faqs: {
    title: "Frequently asked questions",
    description: "Maintain answers shown to the public.",
    table: "faqs",
    permission: "content",
    create: true,
    fields: [
      text("question", "Question", true),
      textarea("answer", "Answer", true),
      text("category", "Category"),
      { key: "sort_order", label: "Sort order", type: "number" },
      checkbox("is_active", "Published"),
    ],
    columns: ["question", "category", "is_active"],
  },
  testimonials: {
    title: "Testimonials",
    description: "Manage permissioned testimonials. Do not publish personal data without consent.",
    table: "testimonials",
    permission: "content",
    create: true,
    fields: [
      text("name", "Display name", true),
      text("role", "Role or context"),
      textarea("quote", "Testimonial", true),
      checkbox("is_active", "Published"),
    ],
    columns: ["name", "role", "is_active"],
  },
  decisions: {
    title: "Governance decisions",
    description: "Draft decisions and collect attributable approvals.",
    table: "workspace_decisions",
    permission: "governance",
    create: true,
    fields: [
      text("title", "Decision", true),
      textarea("description", "Context", true),
      textarea("decision_text", "Decision text", true),
      text("responsible_party", "Responsible party", true),
      { key: "required_approvals", label: "Required owner approvals", type: "number", min: 1, max: 2 },
      selectField("workflow_state", "Workflow state", ["pending", "in_review", "blocked"], true),
    ],
    columns: ["title", "workflow_state", "required_approvals", "decision_text"],
    detailColumns: ["category", "review_id"],
  },
  enquiries: {
    title: "Enquiries",
    description: "Review inbound enquiries (read-only). Limit exposure of personal information.",
    table: "enquiries",
    permission: "operations",
    create: false,
    fields: [],
    columns: ["name", "email", "subject", "status", "created_at"],
    detailColumns: ["message"],
  },
  orders: {
    title: "Orders",
    description: "Review operational records (read-only); changes remain restricted by database policy.",
    table: "orders",
    permission: "operations",
    create: false,
    fields: [],
    columns: ["id", "student_id", "subject", "status", "created_at"],
    detailColumns: ["academic_level", "requested_support", "deadline", "referencing_style", "instructions", "integrity_flag"],
  },
  complaints: {
    title: "Complaints",
    description: "Track complaints and resolution records (read-only).",
    table: "complaints",
    permission: "operations",
    create: false,
    fields: [],
    columns: ["id", "subject", "status", "created_at"],
    detailColumns: ["user_id", "order_id", "description", "resolution"],
  },
  invoices: {
    title: "Invoices",
    description: "Issue numbered client invoices linked directly to your Chart of Accounts. Prepare balanced double-entry journals (with IAS 21 FX for ZWG) once sent, paid, or overdue.",
    table: "invoices",
    permission: "finance",
    create: true,
    fields: [
      text("invoice_no", "Invoice number", true),
      text("student_id", "Customer profile ID"),
      { key: "amount", label: "Amount", type: "number", min: 0 },
      text("currency", "Currency (e.g. USD, ZWG)", true),
      { key: "due_date", label: "Due date", type: "date" },
      status(["draft", "sent", "paid", "overdue", "cancelled"]),
      {
        key: "debit_account_id",
        label: "Debit account (Chart of Accounts)",
        type: "account",
        help: "Typically 1018 · Accounts Receivables (or a bank/wallet for immediate cash invoice).",
      },
      {
        key: "credit_account_id",
        label: "Credit account (Chart of Accounts)",
        type: "account",
        help: "Typically earned Revenue (4000s) or Customer Advances / Unearned Revenue (2100) until earned.",
      },
    ],
    columns: ["invoice_no", "amount", "currency", "status"],
    detailColumns: ["debit_account_id", "credit_account_id", "journal_id"],
  },
  quotes: {
    title: "Quotes",
    description: "Non-posting service quotations. Quotes never affect the General Ledger until converted to an issued invoice or verified receipt.",
    table: "quotes",
    permission: "finance",
    create: true,
    fields: [
      text("quote_no", "Quote number", true),
      text("student_id", "Customer profile ID"),
      { key: "amount", label: "Amount", type: "number", min: 0 },
      text("currency", "Currency (e.g. USD, ZWG)", true),
      { key: "validity_until", label: "Valid until", type: "date" },
      status(["draft", "sent", "cancelled"]),
    ],
    columns: ["quote_no", "amount", "currency", "status"],
  },
  expenses: {
    title: "Expenses",
    description: "Record operating expenses linked to your Chart of Accounts. Approved or paid expenses can prepare a linked GL journal with 1 click (including IAS 21 FX for ZWG).",
    table: "expenses",
    permission: "finance",
    create: true,
    fields: [
      text("expense_no", "Expense number", true),
      { key: "expense_date", label: "Expense date", type: "date" },
      text("category", "Category", true),
      textarea("description", "Description", true),
      { key: "amount", label: "Amount", type: "number", min: 0 },
      text("currency", "Currency (e.g. USD, ZWG)", true),
      text("paid_from", "Paid from"),
      status(["pending", "approved", "paid", "rejected"]),
      {
        key: "debit_account_id",
        label: "Debit account (Expense / Asset)",
        type: "account",
        help: "Select the matching Expense account (5000s/6000s) or Computer/IT Equipment (1022) if capitalised.",
      },
      {
        key: "credit_account_id",
        label: "Credit account (Bank / Wallet / Payable)",
        type: "account",
        help: "Select the Cash/Bank/Wallet paid from (1010–1017) or Accounts Payable (2010) if unpaid.",
      },
    ],
    columns: ["expense_no", "expense_date", "category", "amount", "currency", "status"],
    detailColumns: ["debit_account_id", "credit_account_id", "journal_id"],
  },
  receipts: {
    title: "Receipts & manual verification",
    description:
      "Record incoming manual payment references (EcoCash, InnBucks, OneMoney, POSB, Petty Cash). Never store PINs, OTPs, passwords, or full card numbers. Verified receipts connect straight to your General Ledger.",
    table: "receipts",
    permission: "finance",
    create: true,
    fields: [
      text("receipt_no", "Receipt number", true),
      text("invoice_id", "Invoice ID (optional UUID)"),
      { key: "amount", label: "Amount", type: "number", min: 0 },
      text("currency", "Currency (e.g. USD, ZWG)", true),
      text("method", "Payment method (e.g. EcoCash, POSB, InnBucks)"),
      text("transaction_reference", "Transaction reference"),
      { key: "payment_date", label: "Payment date", type: "date" },
      status(["pending", "verified", "rejected", "cancelled"]),
      {
        key: "debit_account_id",
        label: "Debit account (Cash / Bank / Wallet)",
        type: "account",
        help: "Select where funds landed (e.g. 1012 · POSB USD, 1014 · EcoCash USD, 1015 · EcoCash ZWG).",
      },
      {
        key: "credit_account_id",
        label: "Credit account (Receivable / Advance / Revenue)",
        type: "account",
        help: "Credit 1018 · Accounts Receivables (if settling an invoice) or Customer Advances (2100) for deposits.",
      },
    ],
    columns: ["receipt_no", "amount", "currency", "method", "status"],
    detailColumns: ["invoice_id", "transaction_reference", "payment_date", "verified_by", "verified_at", "debit_account_id", "credit_account_id", "journal_id"],
  },
};

export const settings: Record<string, { title: string; description: string; fields: Field[] }> = {
  business: {
    title: "Business details",
    description: "Public identity, physical address, and contact configuration shown on the website and all generated receipts, quotes, invoices, and documents.",
    fields: [
      text("name", "Display name", true),
      text("legal_name", "Legal name", true),
      text("structure", "Business structure"),
      textarea("address", "Physical / business address"),
      textarea("target_markets", "Markets and jurisdiction"),
      { key: "public_email", label: "Public email", type: "email" },
      text("phone", "Public phone"),
      text("whatsapp", "WhatsApp number"),
      { key: "canonical_url", label: "Canonical website URL", type: "url" },
    ],
  },
  homepage: {
    title: "Homepage copy",
    description: "Edit public homepage text.",
    fields: [
      text("eyebrow", "Eyebrow"),
      text("headline", "Headline", true),
      textarea("description", "Description", true),
      textarea("pricing_note", "Pricing note"),
      text("how_title", "How it works title"),
      text("step1_title", "Step 1 title"),
      textarea("step1_body", "Step 1 text"),
      text("step2_title", "Step 2 title"),
      textarea("step2_body", "Step 2 text"),
      text("step3_title", "Step 3 title"),
      textarea("step3_body", "Step 3 text"),
    ],
  },
  service_page: {
    title: "Service-page copy",
    description: "Edit catalogue introduction.",
    fields: [
      text("title", "Title", true),
      textarea("description", "Description", true),
    ],
  },
  founders: {
    title: "Founders, media & links",
    description:
      "Upload founder profile photos, image galleries, and intro videos, and edit biographies, direct contacts, all social media handles, and custom essential links.",
    fields: [
      text("pardon_name", "Founder 1 name", true),
      text("pardon_role", "Founder 1 role / speciality"),
      { key: "pardon_email", label: "Founder 1 public email", type: "email" },
      text("pardon_phone", "Founder 1 phone"),
      text("pardon_whatsapp", "Founder 1 WhatsApp digits"),
      text("pardon_photo_url", "Founder 1 profile photo URL"),
      text("pardon_video_url", "Founder 1 featured video URL"),
      text("pardon_gallery", "Founder 1 gallery images"),
      text("pardon_videos", "Founder 1 videos"),
      text("pardon_linkedin", "Founder 1 LinkedIn"),
      text("pardon_facebook", "Founder 1 Facebook"),
      text("pardon_instagram", "Founder 1 Instagram"),
      text("pardon_x", "Founder 1 X / Twitter"),
      text("pardon_tiktok", "Founder 1 TikTok"),
      text("pardon_youtube", "Founder 1 YouTube"),
      text("pardon_github", "Founder 1 GitHub"),
      text("pardon_website", "Founder 1 Website / Portfolio"),
      text("pardon_links", "Founder 1 essential links"),
      textarea("pardon_bio", "Founder 1 biography"),
      text("tatenda_name", "Founder 2 name", true),
      text("tatenda_role", "Founder 2 role / speciality"),
      { key: "tatenda_email", label: "Founder 2 public email", type: "email" },
      text("tatenda_phone", "Founder 2 phone"),
      text("tatenda_whatsapp", "Founder 2 WhatsApp digits"),
      text("tatenda_photo_url", "Founder 2 profile photo URL"),
      text("tatenda_video_url", "Founder 2 featured video URL"),
      text("tatenda_gallery", "Founder 2 gallery images"),
      text("tatenda_videos", "Founder 2 videos"),
      text("tatenda_linkedin", "Founder 2 LinkedIn"),
      text("tatenda_facebook", "Founder 2 Facebook"),
      text("tatenda_instagram", "Founder 2 Instagram"),
      text("tatenda_x", "Founder 2 X / Twitter"),
      text("tatenda_tiktok", "Founder 2 TikTok"),
      text("tatenda_youtube", "Founder 2 YouTube"),
      text("tatenda_github", "Founder 2 GitHub"),
      text("tatenda_website", "Founder 2 Website / Portfolio"),
      text("tatenda_links", "Founder 2 essential links"),
      textarea("tatenda_bio", "Founder 2 biography"),
    ],
  },
  commercial: {
    title: "Commercial terms",
    description: "Unapproved policy text must remain clearly identified as a draft.",
    fields: [
      { key: "quote_validity_days", label: "Quote validity days", type: "number", min: 1, max: 365 },
      text("deposit_mode", "Deposit policy"),
      textarea("turnaround_rule", "Turnaround rule"),
      textarea("refund_rule", "Refund rule"),
      textarea("revision_rule", "Revision rule"),
    ],
  },
  payments: {
    title: "Public payment methods",
    description:
      "Controls the payment method cards displayed on the home page, /payments, and printed invoices/quotes. Leave an account number blank to show 'Confirmed on your written invoice'.",
    fields: [
      text("headline", "Section headline", true),
      textarea("intro", "Introduction text"),
      text("currencies", "Accepted currencies (comma-separated)"),
      text("posb_usd_account", "POSB USD bank account number (optional public display)"),
      text("posb_zwg_account", "POSB ZWG / ZiG bank account number (optional public display)"),
      text("ecocash_account", "EcoCash number (optional public display)"),
      text("innbucks_account", "InnBucks number (optional public display)"),
      text("onemoney_account", "OneMoney number (optional public display)"),
      text("account_holder_note", "Verification note"),
      textarea("instructions", "Security & quote instructions"),
      textarea("other_methods", "Other / international payment note"),
    ],
  },
};
