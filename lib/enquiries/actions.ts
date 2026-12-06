"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { EnquiryRow } from "@/lib/enquiries/types";

export type EnquiryActionResult<T = EnquiryRow> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function errMsg(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "message" in error) {
    const m = String((error as { message?: unknown }).message || "").trim();
    if (m) return m;
  }
  return fallback;
}

export async function submitPublicEnquiryAction(input: {
  name: unknown;
  email: unknown;
  phone?: unknown;
  whatsapp_number?: unknown;
  category?: unknown;
  academic_level?: unknown;
  preferred_contact?: unknown;
  subject: unknown;
  message: unknown;
  consent: boolean;
  policy_id?: string;
  website?: unknown;
}): Promise<{ ok: true; enquiry_code: string; id?: string } | { ok: false; error: string }> {
  const honeypot = String(input.website || "").trim();
  if (honeypot) {
    return { ok: true, enquiry_code: "ENQ-RECEIVED" };
  }

  const name = String(input.name || "").trim();
  const email = String(input.email || "").trim().toLowerCase();
  const phone = String(input.phone || "").trim();
  const whatsapp = String(input.whatsapp_number || phone || "").trim();
  const subject = String(input.subject || "").trim();
  const message = String(input.message || "").trim();
  const category = String(input.category || "general").trim().toLowerCase();
  const academic_level = String(input.academic_level || "").trim();
  const preferred_contact = String(input.preferred_contact || "email").trim().toLowerCase();

  if (!input.consent) {
    return { ok: false, error: "Please confirm privacy consent before sending your enquiry." };
  }
  if (name.length < 2 || name.length > 160) {
    return { ok: false, error: "Please enter your name (2 to 160 characters)." };
  }
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  if (subject.length < 2 || subject.length > 200) {
    return { ok: false, error: "Please enter a clear subject (2 to 200 characters)." };
  }
  if (message.length < 10 || message.length > 5000) {
    return { ok: false, error: "Please describe your enquiry in 10 to 5,000 characters." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_public_enquiry", {
    p_input: {
      name,
      email,
      phone: phone || null,
      whatsapp_number: whatsapp || null,
      category,
      academic_level: academic_level || null,
      preferred_contact,
      subject,
      message,
      consent: true,
      policy_id: input.policy_id || null,
      website: "",
    },
  });

  if (error) {
    return { ok: false, error: errMsg(error, "Could not save enquiry. Please try again.") };
  }

  revalidatePath("/admin/enquiries");
  revalidatePath("/admin/manage/enquiries");
  revalidatePath("/manage/enquiries");
  revalidatePath("/admin/founder");

  const payload = (data || {}) as { id?: string; enquiry_code?: string };
  return {
    ok: true,
    id: payload.id,
    enquiry_code: payload.enquiry_code || "ENQ-SAVED",
  };
}

export async function createManualEnquiryAction(input: {
  name: string;
  email?: string;
  phone?: string;
  whatsapp_number?: string;
  subject: string;
  message: string;
  category?: string;
  academic_level?: string;
  preferred_contact?: string;
  source?: string;
  priority?: string;
  status?: string;
  assigned_to?: string | null;
  follow_up_at?: string | null;
  internal_notes?: string;
}): Promise<EnquiryActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("workspace_create_enquiry", {
    p_input: input,
  });
  if (error) {
    return { ok: false, error: errMsg(error, "Failed to log enquiry.") };
  }
  revalidatePath("/admin/enquiries");
  revalidatePath("/admin/manage/enquiries");
  revalidatePath("/manage/enquiries");
  revalidatePath("/admin/founder");
  return { ok: true, data: data as EnquiryRow };
}

export async function updateEnquiryAction(
  id: string,
  values: {
    status?: string;
    priority?: string;
    category?: string;
    preferred_contact?: string;
    phone?: string | null;
    whatsapp_number?: string | null;
    academic_level?: string | null;
    assigned_to?: string | null;
    converted_order_id?: string | null;
    follow_up_at?: string | null;
    internal_notes?: string | null;
    response_summary?: string | null;
  },
  expectedRevision?: number,
): Promise<EnquiryActionResult> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return { ok: false, error: "Invalid enquiry ID." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("workspace_update_enquiry", {
    p_id: id,
    p_values: values,
    p_expected_revision: expectedRevision ?? null,
  });
  if (error) {
    return { ok: false, error: errMsg(error, "Failed to update enquiry.") };
  }
  revalidatePath("/admin/enquiries");
  revalidatePath("/admin/manage/enquiries");
  revalidatePath("/manage/enquiries");
  revalidatePath("/admin/founder");
  return { ok: true, data: data as EnquiryRow };
}

export async function deleteEnquiryAction(id: string): Promise<EnquiryActionResult<boolean>> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return { ok: false, error: "Invalid enquiry ID." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("workspace_delete_enquiry", { p_id: id });
  if (error) {
    return { ok: false, error: errMsg(error, "Failed to delete enquiry.") };
  }
  revalidatePath("/admin/enquiries");
  revalidatePath("/admin/manage/enquiries");
  revalidatePath("/manage/enquiries");
  revalidatePath("/admin/founder");
  return { ok: true, data: true };
}
