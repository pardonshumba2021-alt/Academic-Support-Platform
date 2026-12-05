export type WorkRecord = {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  deadline: string | null;
  created_at: string;
  flagged?: boolean;
  details?: Record<string, string | null>;
};

export type ExecutiveData = {
  name: string;
  people: number | null;
  orders: number | null;
  enquiries: number | null;
  reviewCount: number | null;
  records: WorkRecord[];
  monthly: { label: string; key: string; count: number }[];
  audit: { id: string; action: string; entity_type: string; created_at: string }[];
  errors: string[];
  generatedAt: string;
  preview: boolean;
};

export function statusLabel(value: string) {
  return String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function dateLabel(value: string | null) {
  if (!value) return "Not set";
  const parsed = new Date(value.length === 10 ? `${value}T12:00:00Z` : value);
  if (Number.isNaN(parsed.getTime())) return "Not set";
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Harare",
  });
}
