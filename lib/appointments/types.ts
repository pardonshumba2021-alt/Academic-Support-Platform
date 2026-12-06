export type AppointmentStatus =
  | "requested"
  | "proposed"
  | "reschedule_requested"
  | "confirmed"
  | "scheduled"
  | "completed"
  | "cancelled"
  | "declined"
  | "no_show";

export type AppointmentSessionType =
  | "tutoring"
  | "research_coaching"
  | "dissertation_supervision"
  | "editing_walkthrough"
  | "data_analysis"
  | "consultation"
  | "onboarding"
  | "follow_up";

export type AppointmentMeetingMode =
  | "video"
  | "whatsapp_call"
  | "phone_call"
  | "in_person"
  | "in_app_message";

export type AppointmentAction =
  | "confirm"
  | "propose_time"
  | "request_reschedule"
  | "assign"
  | "update_details"
  | "complete"
  | "no_show"
  | "decline"
  | "cancel";

export type AppointmentRow = {
  id: string;
  appointment_code: string | null;
  order_id: string | null;
  tutor_id: string | null;
  student_id: string | null;
  enquiry_id: string | null;
  title: string;
  session_type: string;
  agenda: string | null;
  scheduled_at: string;
  duration_minutes: number;
  timezone: string;
  meeting_mode: string;
  meeting_provider: string | null;
  meeting_location: string | null;
  meeting_link_placeholder: string | null;
  status: string;
  proposed_scheduled_at: string | null;
  proposed_by: string | null;
  proposed_note: string | null;
  reschedule_policy: string;
  reschedule_count: number;
  session_summary: string | null;
  requested_by: string | null;
  confirmed_at: string | null;
  confirmed_by: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
  workspace_revision: number;
};

export type AppointmentNoteRow = {
  id: string;
  appointment_id: string;
  author_id: string;
  body: string;
  is_internal: boolean;
  created_at: string;
};

export type DirectoryPerson = {
  id: string;
  full_name: string | null;
  role: string;
  email?: string | null;
  student_code?: string | null;
  whatsapp_number?: string | null;
};

export type DirectoryOrder = {
  id: string;
  order_code: string | null;
  subject: string | null;
  student_id: string | null;
  student_full_name?: string | null;
  assigned_to: string | null;
  status: string | null;
};

export type AppointmentDirectory = {
  staff: DirectoryPerson[];
  students: DirectoryPerson[];
  orders: DirectoryOrder[];
  people: DirectoryPerson[];
};

export type PrefillEnquiry = {
  id: string;
  enquiry_code: string | null;
  name: string | null;
  email: string | null;
  subject: string | null;
  message: string | null;
  category: string | null;
};

export const DEFAULT_RESCHEDULE_POLICY =
  "Reschedule or cancel at least 12 hours before a confirmed session. Times remain tentative until accepted by assigned staff.";

export const APPOINTMENT_STATUSES: Array<{
  value: AppointmentStatus;
  label: string;
  shortLabel: string;
  tone: "mint" | "amber" | "blue" | "red" | "neutral";
  isPending?: boolean;
  isActiveConfirmed?: boolean;
  isClosed?: boolean;
}> = [
  {
    value: "requested",
    label: "Pending staff review",
    shortLabel: "Requested",
    tone: "amber",
    isPending: true,
  },
  {
    value: "proposed",
    label: "Time proposed — awaiting confirmation",
    shortLabel: "Proposed",
    tone: "blue",
    isPending: true,
  },
  {
    value: "reschedule_requested",
    label: "Reschedule requested (tentative)",
    shortLabel: "Reschedule req.",
    tone: "amber",
    isPending: true,
  },
  {
    value: "confirmed",
    label: "Confirmed",
    shortLabel: "Confirmed",
    tone: "mint",
    isActiveConfirmed: true,
  },
  {
    value: "scheduled",
    label: "Confirmed (scheduled)",
    shortLabel: "Scheduled",
    tone: "mint",
    isActiveConfirmed: true,
  },
  {
    value: "completed",
    label: "Completed",
    shortLabel: "Completed",
    tone: "mint",
    isClosed: true,
  },
  {
    value: "cancelled",
    label: "Cancelled",
    shortLabel: "Cancelled",
    tone: "neutral",
    isClosed: true,
  },
  {
    value: "declined",
    label: "Declined",
    shortLabel: "Declined",
    tone: "red",
    isClosed: true,
  },
  {
    value: "no_show",
    label: "No-show",
    shortLabel: "No-show",
    tone: "red",
    isClosed: true,
  },
];

export const SESSION_TYPES: Array<{ value: AppointmentSessionType; label: string }> = [
  { value: "tutoring", label: "1-on-1 Tutoring Session" },
  { value: "research_coaching", label: "Research & Methodology Coaching" },
  { value: "dissertation_supervision", label: "Dissertation / Thesis Guidance" },
  { value: "editing_walkthrough", label: "Editing, Feedback & Citations Walkthrough" },
  { value: "data_analysis", label: "Data Analysis Session (SPSS / R / Excel / Python)" },
  { value: "consultation", label: "Initial Discovery Consultation" },
  { value: "onboarding", label: "Order Scoping & Onboarding" },
  { value: "follow_up", label: "Progress Check-in / Follow-up" },
];

export const MEETING_MODES: Array<{ value: AppointmentMeetingMode; label: string }> = [
  { value: "video", label: "Video call (Zoom / Meet / Teams)" },
  { value: "whatsapp_call", label: "WhatsApp voice / video call" },
  { value: "phone_call", label: "Direct phone call" },
  { value: "in_person", label: "In-person (Harare office / agreed venue)" },
  { value: "in_app_message", label: "Async written walkthrough (in-app)" },
];

export const DURATION_OPTIONS = [
  { value: 30, label: "30 minutes" },
  { value: 45, label: "45 minutes" },
  { value: 60, label: "60 minutes (1 hour)" },
  { value: 90, label: "90 minutes (1.5 hours)" },
  { value: 120, label: "120 minutes (2 hours)" },
  { value: 180, label: "180 minutes (3 hours)" },
];

export const COMMON_TIMEZONES = [
  { value: "Africa/Harare", label: "Africa/Harare (CAT · UTC+2)" },
  { value: "Africa/Johannesburg", label: "Africa/Johannesburg (SAST · UTC+2)" },
  { value: "Africa/Gaborone", label: "Africa/Gaborone (CAT · UTC+2)" },
  { value: "Africa/Lusaka", label: "Africa/Lusaka (CAT · UTC+2)" },
  { value: "Africa/Windhoek", label: "Africa/Windhoek (CAT · UTC+2)" },
  { value: "Africa/Nairobi", label: "Africa/Nairobi (EAT · UTC+3)" },
  { value: "Africa/Lagos", label: "Africa/Lagos (WAT · UTC+1)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "Europe/Berlin", label: "Europe/Berlin (CET/CEST)" },
  { value: "America/New_York", label: "America/New_York (EST/EDT)" },
  { value: "America/Chicago", label: "America/Chicago (CST/CDT)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PST/PDT)" },
  { value: "Asia/Dubai", label: "Asia/Dubai (GST · UTC+4)" },
  { value: "Australia/Sydney", label: "Australia/Sydney (AEST/AEDT)" },
  { value: "UTC", label: "UTC (Coordinated Universal Time)" },
];

export function appointmentStatusMeta(status: string | null | undefined) {
  const key = String(status || "requested").toLowerCase();
  return (
    APPOINTMENT_STATUSES.find((s) => s.value === key) || {
      value: "requested" as AppointmentStatus,
      label: key.replace(/_/g, " "),
      shortLabel: key.replace(/_/g, " "),
      tone: "neutral" as const,
    }
  );
}

export function sessionTypeLabel(type: string | null | undefined): string {
  const key = String(type || "tutoring").toLowerCase();
  return SESSION_TYPES.find((t) => t.value === key)?.label || key.replace(/_/g, " ");
}

export function meetingModeLabel(mode: string | null | undefined): string {
  const key = String(mode || "video").toLowerCase();
  return MEETING_MODES.find((m) => m.value === key)?.label || key.replace(/_/g, " ");
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return /^https?:\/\/[^\s<>"]+$/i.test(trimmed);
}

export function formatInTimeZone(iso: string | null | undefined, tz = "Africa/Harare"): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  } catch {
    return d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  }
}

export function formatRelativeSlot(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return "";
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return "";
  const diffMin = Math.round((ms - nowMs) / 60_000);
  if (Math.abs(diffMin) < 2) return "Now";
  if (diffMin > 0) {
    if (diffMin < 60) return `In ${diffMin} min`;
    const hrs = Math.round(diffMin / 60);
    if (hrs < 48) return `In ${hrs}h`;
    const days = Math.round(diffMin / 1440);
    return `In ${days} day${days === 1 ? "" : "s"}`;
  }
  const pastMin = Math.abs(diffMin);
  if (pastMin < 60) return `${pastMin} min ago`;
  const hrs = Math.round(pastMin / 60);
  if (hrs < 48) return `${hrs}h ago`;
  const days = Math.round(pastMin / 1440);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export function isWithinRescheduleNoticeWindow(
  iso: string | null | undefined,
  noticeHours = 12,
  nowMs = Date.now(),
): boolean {
  if (!iso) return false;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return false;
  const diffHours = (ms - nowMs) / 3_600_000;
  return diffHours > 0 && diffHours < noticeHours;
}

function formatIcsUtc(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    date.getUTCFullYear().toString() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    "T" +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    "Z"
  );
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Generates a pure, opt-in RFC 5545 `.ics` calendar invite string.
 * Downloaded locally only when a user clicks "Download .ics" — zero external calendar sync.
 */
export function buildAppointmentIcs(
  row: AppointmentRow,
  opts?: { contactName?: string; orderCode?: string; brandName?: string },
): string {
  const start = new Date(row.scheduled_at);
  const end = new Date(start.getTime() + Math.max(15, row.duration_minutes || 60) * 60_000);
  const now = new Date();
  const code = row.appointment_code || row.id.slice(0, 8).toUpperCase();
  const isConfirmed = row.status === "confirmed" || row.status === "scheduled";
  const brand = opts?.brandName || "Academic Support Platform";

  const descParts = [
    `Reference: ${code}`,
    `Status: ${appointmentStatusMeta(row.status).label}`,
    `Session type: ${sessionTypeLabel(row.session_type)}`,
    `Mode: ${meetingModeLabel(row.meeting_mode)}`,
    `Time zone: ${row.timezone || "Africa/Harare"}`,
  ];
  if (opts?.orderCode) descParts.push(`Order: ${opts.orderCode}`);
  if (opts?.contactName) descParts.push(`Assigned contact: ${opts.contactName}`);
  if (isSafeHttpUrl(row.meeting_link_placeholder)) {
    descParts.push(`Meeting link: ${row.meeting_link_placeholder!.trim()}`);
  }
  if (row.agenda) descParts.push(`Agenda: ${row.agenda}`);
  descParts.push(`Rescheduling rule: ${row.reschedule_policy || DEFAULT_RESCHEDULE_POLICY}`);

  const location = isSafeHttpUrl(row.meeting_link_placeholder)
    ? row.meeting_link_placeholder!.trim()
    : row.meeting_location || row.meeting_provider || meetingModeLabel(row.meeting_mode);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${escapeIcsText(brand)}//Appointments//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${code}@academicsupportplatform.local`,
    `DTSTAMP:${formatIcsUtc(now)}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `STATUS:${isConfirmed ? "CONFIRMED" : "TENTATIVE"}`,
    `SUMMARY:${escapeIcsText(`${isConfirmed ? "" : "[TENTATIVE] "}${row.title} (${code})`)}`,
    `DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`,
    `LOCATION:${escapeIcsText(location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}

/**
 * Converts a YYYY-MM-DDTHH:mm local datetime string into an ISO UTC timestamp.
 */
export function defaultTomorrowLocalSlot(hour = 10, minute = 0): string {
  const d = new Date(Date.now() + 24 * 3_600_000);
  d.setHours(hour, minute, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
