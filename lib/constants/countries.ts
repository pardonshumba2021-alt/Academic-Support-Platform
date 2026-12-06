export type CountryDialOption = {
  country: string;
  iso: string;
  dial: string;
};

export const COUNTRY_DIAL_CODES: CountryDialOption[] = [
  { country: "Zimbabwe", iso: "ZW", dial: "+263" },
  { country: "South Africa", iso: "ZA", dial: "+27" },
  { country: "Botswana", iso: "BW", dial: "+267" },
  { country: "Zambia", iso: "ZM", dial: "+260" },
  { country: "Namibia", iso: "NA", dial: "+264" },
  { country: "Mozambique", iso: "MZ", dial: "+258" },
  { country: "Malawi", iso: "MW", dial: "+265" },
  { country: "Eswatini", iso: "SZ", dial: "+268" },
  { country: "Lesotho", iso: "LS", dial: "+266" },
  { country: "United Kingdom", iso: "GB", dial: "+44" },
  { country: "United States", iso: "US", dial: "+1" },
  { country: "Canada", iso: "CA", dial: "+1" },
  { country: "Australia", iso: "AU", dial: "+61" },
  { country: "New Zealand", iso: "NZ", dial: "+64" },
  { country: "Ireland", iso: "IE", dial: "+353" },
  { country: "Kenya", iso: "KE", dial: "+254" },
  { country: "Uganda", iso: "UG", dial: "+256" },
  { country: "Tanzania", iso: "TZ", dial: "+255" },
  { country: "Rwanda", iso: "RW", dial: "+250" },
  { country: "Nigeria", iso: "NG", dial: "+234" },
  { country: "Ghana", iso: "GH", dial: "+233" },
  { country: "Ethiopia", iso: "ET", dial: "+251" },
  { country: "Egypt", iso: "EG", dial: "+20" },
  { country: "Morocco", iso: "MA", dial: "+212" },
  { country: "Mauritius", iso: "MU", dial: "+230" },
  { country: "Angola", iso: "AO", dial: "+244" },
  { country: "Democratic Republic of the Congo", iso: "CD", dial: "+243" },
  { country: "Cameroon", iso: "CM", dial: "+237" },
  { country: "Senegal", iso: "SN", dial: "+221" },
  { country: "United Arab Emirates", iso: "AE", dial: "+971" },
  { country: "Saudi Arabia", iso: "SA", dial: "+966" },
  { country: "Qatar", iso: "QA", dial: "+974" },
  { country: "Kuwait", iso: "KW", dial: "+965" },
  { country: "Oman", iso: "OM", dial: "+968" },
  { country: "Bahrain", iso: "BH", dial: "+973" },
  { country: "Germany", iso: "DE", dial: "+49" },
  { country: "France", iso: "FR", dial: "+33" },
  { country: "Netherlands", iso: "NL", dial: "+31" },
  { country: "Belgium", iso: "BE", dial: "+32" },
  { country: "Switzerland", iso: "CH", dial: "+41" },
  { country: "Austria", iso: "AT", dial: "+43" },
  { country: "Italy", iso: "IT", dial: "+39" },
  { country: "Spain", iso: "ES", dial: "+34" },
  { country: "Portugal", iso: "PT", dial: "+351" },
  { country: "Sweden", iso: "SE", dial: "+46" },
  { country: "Norway", iso: "NO", dial: "+47" },
  { country: "Denmark", iso: "DK", dial: "+45" },
  { country: "Finland", iso: "FI", dial: "+358" },
  { country: "Poland", iso: "PL", dial: "+48" },
  { country: "Czech Republic", iso: "CZ", dial: "+420" },
  { country: "Cyprus", iso: "CY", dial: "+357" },
  { country: "Greece", iso: "GR", dial: "+30" },
  { country: "Turkey", iso: "TR", dial: "+90" },
  { country: "Russia", iso: "RU", dial: "+7" },
  { country: "India", iso: "IN", dial: "+91" },
  { country: "Pakistan", iso: "PK", dial: "+92" },
  { country: "Bangladesh", iso: "BD", dial: "+880" },
  { country: "Sri Lanka", iso: "LK", dial: "+94" },
  { country: "China", iso: "CN", dial: "+86" },
  { country: "Malaysia", iso: "MY", dial: "+60" },
  { country: "Singapore", iso: "SG", dial: "+65" },
  { country: "Indonesia", iso: "ID", dial: "+62" },
  { country: "Philippines", iso: "PH", dial: "+63" },
  { country: "Japan", iso: "JP", dial: "+81" },
  { country: "South Korea", iso: "KR", dial: "+82" },
  { country: "Brazil", iso: "BR", dial: "+55" },
  { country: "Mexico", iso: "MX", dial: "+52" },
  { country: "Jamaica", iso: "JM", dial: "+1876" },
  { country: "Trinidad and Tobago", iso: "TT", dial: "+1868" },
  { country: "Other", iso: "XX", dial: "+" },
];

export const INSTITUTION_TYPES = [
  "University",
  "College",
  "Polytechnic",
  "High School / Secondary School",
  "Primary School",
  "Research Institute",
  "Professional / Examining Body",
  "Technical / Vocational Centre",
  "Other Institution",
  "Independent / Not Applicable",
] as const;

export const ORDER_STATUS_OPTIONS = [
  { value: "submitted", label: "Submitted" },
  { value: "under_review", label: "Under review" },
  { value: "quoted", label: "Quoted" },
  { value: "accepted", label: "Accepted" },
  { value: "in_progress", label: "In progress" },
  { value: "awaiting_review", label: "Awaiting review" },
  { value: "completed", label: "Completed / Ready" },
  { value: "paused_integrity", label: "Paused (integrity)" },
  { value: "cancelled", label: "Cancelled" },
] as const;

export const FILE_CATEGORY_META: Record<
  string,
  { label: string; staffOnly?: boolean; badge: "green" | "blue" | "gold" | "neutral" }
> = {
  student_brief: { label: "Assignment Brief / Instructions", badge: "blue" },
  student_draft: { label: "Student Draft / Working File", badge: "blue" },
  student_data: { label: "Dataset / Excel / CSV", badge: "gold" },
  supporting_media: { label: "Photos / Screenshots / Media", badge: "neutral" },
  completed_work: { label: "Completed Work / Deliverable", staffOnly: true, badge: "green" },
  feedback_review: { label: "Feedback / Reviewed File", staffOnly: true, badge: "gold" },
  other: { label: "Other Supporting Document", badge: "neutral" },
};

export const ACCEPTED_ORDER_FILE_ATTR = [
  ".pdf",
  ".doc",
  ".docx",
  ".rtf",
  ".odt",
  ".txt",
  ".md",
  ".xls",
  ".xlsx",
  ".xlsm",
  ".xlsb",
  ".ods",
  ".csv",
  ".tsv",
  ".ppt",
  ".pptx",
  ".odp",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".heic",
  ".heif",
  ".bmp",
  ".tif",
  ".tiff",
  ".zip",
  ".rar",
  ".7z",
  ".sav",
  ".dta",
  ".r",
  ".rmd",
  ".py",
  ".ipynb",
  ".json",
  ".xml",
  ".bib",
  ".ris",
  ".tex",
  ".mp3",
  ".m4a",
  ".wav",
  ".mp4",
  "image/*",
].join(",");

export const MAX_ORDER_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

export const BLOCKED_FILE_EXT_RE =
  /\.(exe|bat|cmd|msi|dll|scr|vbs|ps1|sh|com|pif|jar|php|jsp|asp|aspx|hta|cpl)$/i;

export function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() || "document";
  const cleaned = base
    .replace(/[^\w.\-() ]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 140);
  return cleaned || "document";
}

export function formatFileSize(bytes?: number | null): string {
  if (bytes == null || Number.isNaN(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function fileTypeLabel(fileName: string, mime?: string | null): string {
  const ext = (fileName.split(".").pop() || "").toLowerCase();
  if (ext === "pdf" || mime === "application/pdf") return "PDF";
  if (["doc", "docx", "odt", "rtf"].includes(ext)) return "WORD";
  if (["xls", "xlsx", "xlsm", "xlsb", "ods"].includes(ext)) return "EXCEL";
  if (["csv", "tsv"].includes(ext)) return "CSV";
  if (["ppt", "pptx", "odp"].includes(ext)) return "SLIDES";
  if (["jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "bmp", "tif", "tiff"].includes(ext) || mime?.startsWith("image/"))
    return "PHOTO";
  if (["zip", "rar", "7z"].includes(ext)) return "ARCHIVE";
  if (["sav", "dta", "r", "rmd", "py", "ipynb"].includes(ext)) return "DATA";
  if (["mp3", "m4a", "wav"].includes(ext)) return "AUDIO";
  if (["mp4", "mov", "webm"].includes(ext)) return "VIDEO";
  return ext ? ext.toUpperCase().slice(0, 6) : "FILE";
}

export function normalizeWhatsAppE164(countryCode: string | null | undefined, raw: string | null | undefined): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) {
    const digits = trimmed.replace(/\D/g, "");
    return digits.length >= 7 ? `+${digits}` : "";
  }
  if (trimmed.startsWith("00")) {
    const digits = trimmed.slice(2).replace(/\D/g, "");
    return digits.length >= 7 ? `+${digits}` : "";
  }
  const cc = String(countryCode || "").replace(/\D/g, "");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (cc) {
    if (digits.startsWith(cc) && digits.length >= cc.length + 7) {
      return `+${digits}`;
    }
    const local = digits.replace(/^0+/, "");
    return local ? `+${cc}${local}` : "";
  }
  return digits.length >= 7 ? `+${digits}` : trimmed;
}

export function buildWhatsAppDirectUrl(phone: string | null | undefined, message?: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 7) return "";
  const base = `https://wa.me/${digits}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function buildMailtoUrl(email: string | null | undefined, subject: string, body: string): string {
  const clean = String(email || "").trim().replace(/[\s\r\n?#<>]/g, "");
  const at = clean.indexOf("@");
  if (at <= 0 || at === clean.length - 1 || clean.indexOf("@", at + 1) !== -1) return "";
  const local = encodeURIComponent(clean.slice(0, at));
  const domain = encodeURIComponent(clean.slice(at + 1));
  return `mailto:${local}@${domain}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function formatReadableDateTime(raw?: string | null): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatReadableDate(raw?: string | null): string {
  if (!raw) return "—";
  const d = new Date(raw.length === 10 ? `${raw}T00:00:00Z` : raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}
