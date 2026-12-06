export type EnquiryStatus =
  | "new"
  | "in_review"
  | "awaiting_client"
  | "responded"
  | "quoted"
  | "converted"
  | "resolved"
  | "closed"
  | "spam"
  | "archived";

export type EnquiryPriority = "low" | "normal" | "high" | "urgent";

export type EnquiryCategory =
  | "general"
  | "tutoring"
  | "research_coaching"
  | "editing_proofreading"
  | "data_analysis"
  | "quotation"
  | "payment_help"
  | "partnership"
  | "other";

export type EnquiryPreferredContact = "email" | "whatsapp" | "phone" | "either";

export type EnquirySource =
  | "website_contact"
  | "whatsapp_manual"
  | "phone_manual"
  | "email_manual"
  | "referral"
  | "student_portal"
  | "walk_in";

export type EnquiryRow = {
  id: string;
  enquiry_code: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  subject: string | null;
  message: string | null;
  category: string;
  academic_level: string | null;
  preferred_contact: string;
  source: string;
  priority: string;
  status: string;
  assigned_to: string | null;
  internal_notes: string | null;
  response_summary: string | null;
  responded_at: string | null;
  responded_by: string | null;
  resolved_at: string | null;
  follow_up_at: string | null;
  converted_order_id: string | null;
  converted_appointment_id: string | null;
  submitted_by: string | null;
  privacy_consent_at: string | null;
  privacy_policy_id: string | null;
  created_at: string;
  updated_at: string;
  workspace_revision: number;
};

export type EnquiryStaffOption = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string;
};

export type EnquiryOrderOption = {
  id: string;
  order_code: string | null;
  subject: string | null;
  student_full_name: string | null;
  status: string | null;
};

export const ENQUIRY_STATUSES: Array<{
  value: EnquiryStatus;
  label: string;
  tone: "mint" | "amber" | "blue" | "red" | "neutral";
  isClosed?: boolean;
}> = [
  { value: "new", label: "New", tone: "amber" },
  { value: "in_review", label: "In review", tone: "blue" },
  { value: "awaiting_client", label: "Awaiting client", tone: "amber" },
  { value: "responded", label: "Responded", tone: "blue" },
  { value: "quoted", label: "Quoted", tone: "mint" },
  { value: "converted", label: "Converted", tone: "mint", isClosed: true },
  { value: "resolved", label: "Resolved", tone: "mint", isClosed: true },
  { value: "closed", label: "Closed", tone: "neutral", isClosed: true },
  { value: "archived", label: "Archived", tone: "neutral", isClosed: true },
  { value: "spam", label: "Spam", tone: "red", isClosed: true },
];

export const ENQUIRY_PRIORITIES: Array<{
  value: EnquiryPriority;
  label: string;
  tone: "neutral" | "blue" | "amber" | "red";
}> = [
  { value: "low", label: "Low", tone: "neutral" },
  { value: "normal", label: "Normal", tone: "blue" },
  { value: "high", label: "High", tone: "amber" },
  { value: "urgent", label: "Urgent", tone: "red" },
];

export const ENQUIRY_CATEGORIES: Array<{ value: EnquiryCategory; label: string }> = [
  { value: "general", label: "General enquiry" },
  { value: "tutoring", label: "1-on-1 tutoring" },
  { value: "research_coaching", label: "Research & dissertation coaching" },
  { value: "editing_proofreading", label: "Editing, formatting & citations" },
  { value: "data_analysis", label: "Data analysis (SPSS / R / Excel / Python)" },
  { value: "quotation", label: "Written quotation request" },
  { value: "payment_help", label: "Payment & invoice help" },
  { value: "partnership", label: "Institutional / affiliate partnership" },
  { value: "other", label: "Other" },
];

export const ENQUIRY_SOURCES: Array<{ value: EnquirySource; label: string }> = [
  { value: "website_contact", label: "Website /contact form" },
  { value: "whatsapp_manual", label: "WhatsApp (logged by staff)" },
  { value: "phone_manual", label: "Phone call (logged by staff)" },
  { value: "email_manual", label: "Direct email (logged by staff)" },
  { value: "referral", label: "Referral / campus partner" },
  { value: "student_portal", label: "Student portal" },
  { value: "walk_in", label: "In-person / walk-in" },
];

export const ENQUIRY_PREFERRED_CONTACTS: Array<{ value: EnquiryPreferredContact; label: string }> = [
  { value: "email", label: "Email" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "phone", label: "Phone call" },
  { value: "either", label: "Email or WhatsApp" },
];

export const ACADEMIC_LEVEL_OPTIONS = [
  "High School / A-Level",
  "Diploma / Certificate",
  "Undergraduate / Bachelor's",
  "Honours / Postgraduate Diploma",
  "Master's / MBA",
  "PhD / Doctoral",
  "Professional / Institutional",
];

export const CLOSED_ENQUIRY_STATUSES = new Set([
  "converted",
  "resolved",
  "closed",
  "archived",
  "spam",
]);

export function enquiryStatusMeta(status: string | null | undefined) {
  const key = String(status || "new").toLowerCase();
  return (
    ENQUIRY_STATUSES.find((s) => s.value === key) || {
      value: "new" as EnquiryStatus,
      label: key.replace(/_/g, " "),
      tone: "neutral" as const,
    }
  );
}

export function enquiryPriorityMeta(priority: string | null | undefined) {
  const key = String(priority || "normal").toLowerCase();
  return (
    ENQUIRY_PRIORITIES.find((p) => p.value === key) || {
      value: "normal" as EnquiryPriority,
      label: "Normal",
      tone: "blue" as const,
    }
  );
}

export function enquiryCategoryLabel(category: string | null | undefined): string {
  const key = String(category || "general").toLowerCase();
  return ENQUIRY_CATEGORIES.find((c) => c.value === key)?.label || key.replace(/_/g, " ");
}

export function enquirySourceLabel(source: string | null | undefined): string {
  const key = String(source || "website_contact").toLowerCase();
  return ENQUIRY_SOURCES.find((s) => s.value === key)?.label || key.replace(/_/g, " ");
}

export function preferredContactLabel(pref: string | null | undefined): string {
  const key = String(pref || "email").toLowerCase();
  return ENQUIRY_PREFERRED_CONTACTS.find((c) => c.value === key)?.label || key;
}

export function isEnquiryOpen(status: string | null | undefined): boolean {
  return !CLOSED_ENQUIRY_STATUSES.has(String(status || "new").toLowerCase());
}

export function computeAverageFirstResponseHours(rows: EnquiryRow[]): number | null {
  const durations: number[] = [];
  for (const r of rows) {
    if (!r.responded_at || !r.created_at) continue;
    const diffMs = new Date(r.responded_at).getTime() - new Date(r.created_at).getTime();
    if (Number.isFinite(diffMs) && diffMs >= 0) {
      durations.push(diffMs / 3_600_000);
    }
  }
  if (durations.length === 0) return null;
  const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
  return Math.round(avg * 10) / 10;
}

export function buildEnquiryReplyTemplate(row: EnquiryRow, businessName = "Academic Support Platform"): string {
  const ref = row.enquiry_code || row.id.slice(0, 8).toUpperCase();
  const greeting = row.name ? `Hello ${row.name},` : "Hello,";
  return [
    greeting,
    "",
    `Thank you for contacting ${businessName} regarding "${row.subject || "your enquiry"}" (Ref: ${ref}).`,
    "",
    "We have reviewed your message and would be happy to assist. Before any engagement or payment, we can clarify scope, confirm integrity-compliant learning support options, and share a written quotation or schedule a brief consultation session.",
    "",
    "Please share any additional course/topic context (without sending sensitive personal ID documents) and let us know your preferred time if you would like a quick consultation.",
    "",
    "Warm regards,",
    businessName,
  ].join("\n");
}
