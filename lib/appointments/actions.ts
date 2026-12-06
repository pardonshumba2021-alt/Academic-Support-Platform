"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type {
  AppointmentAction,
  AppointmentNoteRow,
  AppointmentRow,
} from "@/lib/appointments/types";

export type AppointmentActionResult<T = AppointmentRow> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function errMsg(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "message" in error) {
    const m = String((error as { message?: unknown }).message || "").trim();
    if (m) return m;
  }
  return fallback;
}

function revalidateAppointmentViews() {
  revalidatePath("/dashboard/appointments");
  revalidatePath("/tutor/schedule");
  revalidatePath("/admin/appointments");
  revalidatePath("/admin/manage/appointments");
  revalidatePath("/manage/appointments");
  revalidatePath("/admin/founder");
  revalidatePath("/admin/enquiries");
}

export async function requestAppointmentAction(input: {
  title: string;
  session_type: string;
  scheduled_at: string;
  duration_minutes: number;
  timezone: string;
  meeting_mode: string;
  agenda?: string;
  order_id?: string | null;
  student_id?: string | null;
  tutor_id?: string | null;
  enquiry_id?: string | null;
  meeting_provider?: string | null;
  meeting_location?: string | null;
  meeting_link_placeholder?: string | null;
  reschedule_policy?: string | null;
  proposed_note?: string | null;
  already_agreed?: boolean;
  as_student?: boolean;
}): Promise<AppointmentActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_appointment", {
    p_input: input,
  });
  if (error) {
    return { ok: false, error: errMsg(error, "Could not save appointment request.") };
  }
  revalidateAppointmentViews();
  return { ok: true, data: data as AppointmentRow };
}

export async function respondAppointmentAction(
  id: string,
  action: AppointmentAction,
  payload: Record<string, unknown> = {},
  expectedRevision?: number,
): Promise<AppointmentActionResult> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return { ok: false, error: "Invalid appointment ID." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("respond_appointment", {
    p_id: id,
    p_action: action,
    p_payload: payload,
    p_expected_revision: expectedRevision ?? null,
  });
  if (error) {
    return { ok: false, error: errMsg(error, "Could not update appointment.") };
  }
  revalidateAppointmentViews();
  return { ok: true, data: data as AppointmentRow };
}

export async function addAppointmentNoteAction(
  appointmentId: string,
  body: string,
  isInternal = false,
): Promise<AppointmentActionResult<AppointmentNoteRow>> {
  if (!/^[0-9a-f-]{36}$/i.test(appointmentId)) {
    return { ok: false, error: "Invalid appointment ID." };
  }
  const clean = String(body || "").trim();
  if (!clean) {
    return { ok: false, error: "Enter a note before posting." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_appointment_note", {
    p_appointment_id: appointmentId,
    p_body: clean,
    p_is_internal: Boolean(isInternal),
  });
  if (error) {
    return { ok: false, error: errMsg(error, "Could not post note.") };
  }
  revalidateAppointmentViews();
  return { ok: true, data: data as AppointmentNoteRow };
}
