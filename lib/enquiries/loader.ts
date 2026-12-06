import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  EnquiryOrderOption,
  EnquiryRow,
  EnquiryStaffOption,
} from "@/lib/enquiries/types";

const ENQUIRY_SELECT = [
  "id",
  "enquiry_code",
  "name",
  "email",
  "phone",
  "whatsapp_number",
  "subject",
  "message",
  "category",
  "academic_level",
  "preferred_contact",
  "source",
  "priority",
  "status",
  "assigned_to",
  "internal_notes",
  "response_summary",
  "responded_at",
  "responded_by",
  "resolved_at",
  "follow_up_at",
  "converted_order_id",
  "converted_appointment_id",
  "submitted_by",
  "privacy_consent_at",
  "privacy_policy_id",
  "created_at",
  "updated_at",
  "workspace_revision",
].join(",");

export type EnquiriesHubPayload = {
  rows: EnquiryRow[];
  staffOptions: EnquiryStaffOption[];
  orderOptions: EnquiryOrderOption[];
  hasPublishedPrivacyPolicy: boolean;
  error: string | null;
};

export async function loadEnquiriesForHub(
  supabase: SupabaseClient,
  opts?: { page?: number; pageSize?: number },
): Promise<EnquiriesHubPayload> {
  const page = Math.max(1, opts?.page ?? 1);
  const pageSize = Math.min(200, Math.max(20, opts?.pageSize ?? 100));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const [enqRes, staffRes, ordersRes, policyRes] = await Promise.all([
    supabase
      .from("enquiries")
      .select(ENQUIRY_SELECT)
      .order("created_at", { ascending: false })
      .range(from, to),
    supabase.rpc("get_assignable_staff"),
    supabase
      .from("orders")
      .select("id,order_code,subject,student_full_name,status")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("policies")
      .select("id")
      .eq("type", "privacy")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle(),
  ]);

  if (enqRes.error) {
    return {
      rows: [],
      staffOptions: [],
      orderOptions: [],
      hasPublishedPrivacyPolicy: Boolean(policyRes.data),
      error: `${enqRes.error.message || "Could not load enquiries"} (${enqRes.error.code || "error"})`,
    };
  }

  return {
    rows: ((enqRes.data || []) as unknown) as EnquiryRow[],
    staffOptions: (Array.isArray(staffRes.data) ? staffRes.data : []) as EnquiryStaffOption[],
    orderOptions: ((ordersRes.data || []) as unknown) as EnquiryOrderOption[],
    hasPublishedPrivacyPolicy: Boolean(policyRes.data),
    error: null,
  };
}
