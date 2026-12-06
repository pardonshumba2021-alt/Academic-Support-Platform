import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AppointmentDirectory,
  AppointmentNoteRow,
  AppointmentRow,
  PrefillEnquiry,
} from "@/lib/appointments/types";

const APPOINTMENT_SELECT = [
  "id",
  "appointment_code",
  "order_id",
  "tutor_id",
  "student_id",
  "enquiry_id",
  "title",
  "session_type",
  "agenda",
  "scheduled_at",
  "duration_minutes",
  "timezone",
  "meeting_mode",
  "meeting_provider",
  "meeting_location",
  "meeting_link_placeholder",
  "status",
  "proposed_scheduled_at",
  "proposed_by",
  "proposed_note",
  "reschedule_policy",
  "reschedule_count",
  "session_summary",
  "requested_by",
  "confirmed_at",
  "confirmed_by",
  "completed_at",
  "cancelled_at",
  "cancelled_by",
  "cancellation_reason",
  "created_at",
  "updated_at",
  "workspace_revision",
].join(",");

export type AppointmentsHubPayload = {
  rows: AppointmentRow[];
  notes: AppointmentNoteRow[];
  directory: AppointmentDirectory;
  prefillEnquiry: PrefillEnquiry | null;
  error: string | null;
};

export async function loadAppointmentsForHub(
  supabase: SupabaseClient,
  opts: {
    scope: "student" | "tutor" | "staff";
    userId: string;
    fromEnquiryId?: string | null;
  },
): Promise<AppointmentsHubPayload> {
  let apptQuery = supabase
    .from("appointments")
    .select(APPOINTMENT_SELECT)
    .order("scheduled_at", { ascending: true })
    .limit(300);

  if (opts.scope === "student") {
    apptQuery = apptQuery.eq("student_id", opts.userId);
  } else if (opts.scope === "tutor") {
    apptQuery = apptQuery.eq("tutor_id", opts.userId);
  }

  const validEnquiryId =
    opts.scope === "staff" && opts.fromEnquiryId && /^[0-9a-f-]{36}$/i.test(opts.fromEnquiryId)
      ? opts.fromEnquiryId
      : null;

  const [apptRes, dirRes, enqRes] = await Promise.all([
    apptQuery,
    supabase.rpc("get_appointment_directory"),
    validEnquiryId
      ? supabase
          .from("enquiries")
          .select("id,enquiry_code,name,email,subject,message,category")
          .eq("id", validEnquiryId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (apptRes.error) {
    return {
      rows: [],
      notes: [],
      directory: { staff: [], students: [], orders: [], people: [] },
      prefillEnquiry: null,
      error: `${apptRes.error.message || "Could not load appointments"} (${apptRes.error.code || "error"})`,
    };
  }

  const rows = ((apptRes.data || []) as unknown) as AppointmentRow[];
  let notes: AppointmentNoteRow[] = [];
  if (rows.length > 0) {
    const ids = rows.map((r) => r.id);
    const { data: noteData } = await supabase
      .from("appointment_notes")
      .select("id,appointment_id,author_id,body,is_internal,created_at")
      .in("appointment_id", ids)
      .order("created_at", { ascending: true })
      .limit(1000);
    notes = ((noteData || []) as unknown) as AppointmentNoteRow[];
  }

  const rawDir = (dirRes.data || {}) as Partial<AppointmentDirectory>;
  const directory: AppointmentDirectory = {
    staff: Array.isArray(rawDir.staff) ? rawDir.staff : [],
    students: Array.isArray(rawDir.students) ? rawDir.students : [],
    orders: Array.isArray(rawDir.orders) ? rawDir.orders : [],
    people: Array.isArray(rawDir.people) ? rawDir.people : [],
  };

  return {
    rows,
    notes,
    directory,
    prefillEnquiry: (enqRes.data as PrefillEnquiry | null) || null,
    error: null,
  };
}
