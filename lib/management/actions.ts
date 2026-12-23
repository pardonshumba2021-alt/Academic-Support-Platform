"use server";
import { createClient } from "@/lib/supabase/server";
import { modules, settings, type Field } from "./registry";
import { PROFILE_UUID, type FinanceCustomer } from "./customer";

export type ActionResult<T = any> = { ok: true; record: T } | { ok: false; error: string };

function message(error: any): string {
  return typeof error?.message === "string"
    ? error.message
    : "The database rejected the request. Check the required migration and your permissions.";
}

function pickAllowedFields(fields: Field[], values: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(values, field.key) && values[field.key] !== undefined) {
      if (field.type === "checkbox") {
        clean[field.key] = values[field.key] === true;
      } else if (field.type === "account" || field.type === "customer") {
        const raw = typeof values[field.key] === "string" ? values[field.key] : "";
        clean[field.key] = String(raw).trim() === "" ? null : String(raw).trim();
      } else {
        clean[field.key] = values[field.key];
      }
    }
  }
  return clean;
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<ActionResult<T>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(name, args);
  if (error) return { ok: false, error: message(error) };
  return { ok: true, record: data as T };
}

export async function saveRecord(
  entity: string,
  id: string | null,
  values: Record<string, unknown>,
  expectedRevision: number,
): Promise<ActionResult> {
  if (!/^[a-z0-9-]{1,48}$/.test(entity)) return { ok: false, error: "Invalid record type." };
  const def = modules[entity];
  if (!def || def.fields.length === 0) {
    return { ok: false, error: "This record type is read-only through this interface." };
  }
  const cleanValues = pickAllowedFields(def.fields, values || {});
  if (typeof cleanValues.student_id === "string" && !PROFILE_UUID.test(cleanValues.student_id)) {
    return { ok: false, error: "Select a registered customer from the list instead of entering an ID manually." };
  }
  return rpc<any>("workspace_save_record", {
    p_entity: entity,
    p_record_id: id,
    p_values: cleanValues,
    p_expected_revision: expectedRevision,
  });
}

export async function searchFinanceCustomers(query: string): Promise<ActionResult<FinanceCustomer[]>> {
  if (typeof query !== "string" || query.length > 100) return { ok: false, error: "Enter a name or student ID (up to 100 characters)." };
  const result = await rpc<FinanceCustomer[]>("workspace_finance_customers", { p_query: query.trim() });
  return result.ok ? result : { ok: false, error: "The customer directory is unavailable. Check your finance permissions and database setup." };
}

export async function saveSetting(
  key: string,
  values: Record<string, unknown>,
  expectedRevision: number,
): Promise<ActionResult> {
  if (!/^[a-z_]{1,64}$/.test(key)) return { ok: false, error: "Invalid setting key." };
  const def = settings[key];
  if (!def) return { ok: false, error: "Unknown setting key." };
  const cleanValues = pickAllowedFields(def.fields, values || {});
  return rpc<any>("workspace_save_setting", {
    p_key: key,
    p_values: cleanValues,
    p_expected_revision: expectedRevision,
  });
}

export async function recordApproval(
  id: string,
  expectedRevision: number,
  outcome: string,
  reason: string,
): Promise<ActionResult> {
  if (!["approve", "reject"].includes(outcome) || reason.trim().length < 3) {
    return { ok: false, error: "Enter a reason and choose a valid decision." };
  }
  return rpc<any>("workspace_record_approval", {
    p_decision_id: id,
    p_expected_revision: expectedRevision,
    p_outcome: outcome,
    p_reason: reason.trim(),
  });
}

export async function setRolePermission(
  role: string,
  permission: string,
  enabled: boolean,
): Promise<ActionResult> {
  return rpc<any>("workspace_set_role_permission", {
    p_role: role,
    p_permission: permission,
    p_enabled: enabled,
  });
}

export async function setPerson(
  id: string,
  role: string,
  suspended: boolean,
  expectedRevision: number,
): Promise<ActionResult> {
  return rpc<any>("workspace_set_person", {
    p_person_id: id,
    p_role: role,
    p_is_suspended: suspended,
    p_expected_revision: expectedRevision,
  });
}

export async function submitEnquiry(input: {
  name: unknown;
  email: unknown;
  subject: unknown;
  message: unknown;
  consent: boolean;
  policy_id: string;
  website: unknown;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const name = String(input.name || "").trim();
  const email = String(input.email || "").trim();
  const subject = String(input.subject || "").trim();
  const body = String(input.message || "").trim();
  if (String(input.website || "").trim()) return { ok: true };
  if (!input.consent) return { ok: false, error: "Privacy consent is required." };
  if (
    name.length < 2 ||
    name.length > 160 ||
    !/^\S+@\S+\.\S+$/.test(email) ||
    email.length > 254 ||
    subject.length < 2 ||
    subject.length > 200 ||
    body.length < 10 ||
    body.length > 5000
  ) {
    return { ok: false, error: "Check the enquiry fields and try again." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_public_enquiry", {
    p_input: {
      name,
      email,
      subject,
      message: body,
      consent: true,
      policy_id: input.policy_id || null,
      website: "",
    },
  });
  return error ? { ok: false, error: message(error) } : { ok: true };
}
