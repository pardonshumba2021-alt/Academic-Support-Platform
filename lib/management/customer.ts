export type FinanceCustomer = { id: string; full_name: string | null; student_code: string | null };

export const PROFILE_UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function customerLabel(customer: FinanceCustomer) {
  return `${customer.full_name?.trim() || "Unnamed customer"} · ${customer.student_code || customer.id}`;
}
