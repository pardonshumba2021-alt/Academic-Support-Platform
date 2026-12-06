/**
 * RFC-4180 compliant CSV / TSV parser & flexible header alias mapper
 * for Employee Register, Monthly Payroll, and Fixed Asset Register imports.
 */

export function normalizeHeader(raw: string): string {
  return String(raw || "")
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function detectDelimiter(sample: string): "," | "\t" | ";" {
  const firstLine = sample.replace(/^\uFEFF/, "").split(/\r?\n/)[0] || "";
  const tabs = (firstLine.match(/\t/g) || []).length;
  const semis = (firstLine.match(/;/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  if (tabs > commas && tabs >= semis) return "\t";
  if (semis > commas && semis > tabs) return ";";
  return ",";
}

export function parseDelimitedText(raw: string): string[][] {
  const text = String(raw || "").replace(/^\uFEFF/, "");
  if (!text.trim()) return [];
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

export function cleanNumericInput(raw: unknown): string {
  const s = String(raw ?? "")
    .replace(/^[=+\-'](?=\d)/, "")
    .replace(/[,$\s]/g, "")
    .replace(/^[A-Z]{3}/i, "")
    .replace(/%$/, "")
    .trim();
  if (!s) return "";
  const n = Number(s);
  return Number.isFinite(n) ? String(n) : "";
}

export function cleanBooleanInput(raw: unknown, fallback = false): boolean {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return fallback;
  return ["true", "yes", "1", "y", "on"].includes(s);
}

export function mapCsvToObjects(
  raw: string,
  aliases: Record<string, string[]>,
): { headers: string[]; objects: Record<string, string>[] } {
  const matrix = parseDelimitedText(raw);
  if (matrix.length < 2) return { headers: matrix[0] || [], objects: [] };

  const headerRow = matrix[0];
  const lookup = new Map<string, string>();
  for (const [targetKey, names] of Object.entries(aliases)) {
    lookup.set(normalizeHeader(targetKey), targetKey);
    for (const a of names) lookup.set(normalizeHeader(a), targetKey);
  }

  const colTargets = headerRow.map((h) => lookup.get(normalizeHeader(h)) || normalizeHeader(h));
  const objects: Record<string, string>[] = [];

  for (let r = 1; r < matrix.length; r++) {
    const line = matrix[r];
    if (!line || !line.some((c) => c.trim().length > 0)) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < colTargets.length; c++) {
      const key = colTargets[c];
      if (!key) continue;
      const val = (line[c] ?? "").replace(/^'(?=[=+\-@])/, "").trim();
      if (val !== "" && !(key in obj)) obj[key] = val;
    }
    if (Object.keys(obj).length > 0) objects.push(obj);
  }

  return { headers: headerRow, objects };
}

export const EMPLOYEE_CSV_ALIASES: Record<string, string[]> = {
  employee_code: ["code", "emp_code", "staff_code", "id", "employee_id", "staff_id"],
  full_name: ["name", "employee_name", "staff_name", "fullname"],
  email: ["email_address", "work_email", "e_mail"],
  phone: ["phone_number", "mobile", "telephone", "cell"],
  whatsapp_number: ["whatsapp", "wa_number"],
  national_id_number: ["national_id", "id_number", "nrc", "zim_id"],
  tax_id_number: ["tin", "tax_id", "zimra_tin", "tax_number"],
  nssa_number: ["nssa", "ssn", "social_security_number"],
  date_of_birth: ["dob", "birth_date"],
  gender: ["sex"],
  nationality: ["citizenship"],
  residential_address: ["address", "home_address"],
  city: ["town"],
  country: ["nation"],
  emergency_contact_name: ["emergency_name", "next_of_kin"],
  emergency_contact_relationship: ["emergency_relationship", "kin_relationship"],
  emergency_contact_phone: ["emergency_phone", "next_of_kin_phone"],
  department: ["dept", "team", "unit"],
  job_title: ["title", "position", "designation"],
  employment_type: ["contract_type", "type", "emp_type"],
  assigned_role: ["role", "platform_role", "access_role"],
  start_date: ["hire_date", "date_joined", "commencement_date"],
  status: ["employment_status"],
  pay_currency: ["currency", "salary_currency"],
  base_salary: ["basic_salary", "salary", "basic", "monthly_salary"],
  housing_allowance: ["housing", "housing_allow"],
  transport_allowance: ["transport", "transport_allow"],
  other_allowance: ["allowances", "other_allow"],
  default_bonus: ["bonus"],
  overtime_hourly_rate: ["ot_rate", "overtime_rate"],
  paye_rate: ["paye_pct", "tax_rate"],
  paye_fixed: ["paye_amount", "fixed_paye"],
  nssa_employee_rate: ["nssa_ee_rate", "nssa_rate"],
  nssa_employer_rate: ["nssa_er_rate"],
  nssa_ceiling: ["nssa_cap"],
  medical_aid_employee: ["medical_aid", "medical_ee"],
  medical_aid_employer: ["medical_er"],
  pension_employee_rate: ["pension_ee_rate", "pension_rate"],
  pension_employer_rate: ["pension_er_rate"],
  loan_deduction: ["loan", "staff_loan"],
  other_deduction: ["deductions", "other_ded"],
  payment_method: ["payout_method", "pay_method"],
  bank_name: ["bank"],
  bank_branch: ["branch"],
  bank_account_name: ["account_name", "account_holder"],
  bank_account_number: ["account_number", "bank_account", "acct_no"],
  mobile_money_number: ["ecocash_number", "wallet_number", "mobile_wallet"],
  notes: ["remarks", "comments"],
};

export const PAYROLL_ITEM_CSV_ALIASES: Record<string, string[]> = {
  employee_code: ["code", "emp_code", "staff_code", "employee_id"],
  full_name: ["name", "employee_name", "staff_name"],
  email: ["email_address", "work_email"],
  department: ["dept"],
  job_title: ["title", "position"],
  standard_days: ["std_days", "working_days"],
  days_worked: ["worked_days", "days"],
  basic_salary: ["basic", "base_salary", "salary"],
  housing_allowance: ["housing"],
  transport_allowance: ["transport"],
  other_allowance: ["other_allow", "allowances"],
  overtime_hours: ["ot_hours"],
  overtime_pay: ["overtime", "ot_pay"],
  bonus: ["bonuses"],
  commission: ["commissions"],
  reimbursements: ["reimbursement", "arrears"],
  paye_tax: ["paye", "income_tax", "tax"],
  aids_levy: ["aids", "levy"],
  nssa_employee: ["nssa_ee", "nssa"],
  medical_aid_employee: ["medical_aid", "medical_ee", "medical"],
  pension_employee: ["pension_ee", "pension"],
  loan_deduction: ["loan", "loan_recovery"],
  unpaid_leave_deduction: ["unpaid_leave", "absenteeism"],
  other_deduction: ["other_ded", "other_deductions"],
  nssa_employer: ["nssa_er", "employer_nssa"],
  medical_aid_employer: ["medical_er", "employer_medical"],
  pension_employer: ["pension_er", "employer_pension"],
  payment_method: ["payout_method"],
  bank_name: ["bank"],
  bank_account_number: ["account_number", "bank_account"],
  mobile_money_number: ["ecocash", "wallet_number"],
  payment_ref: ["reference", "tx_ref"],
  notes: ["remarks", "comment"],
};

export const ASSET_CSV_ALIASES: Record<string, string[]> = {
  asset_code: ["code", "asset_id", "tag", "register_no"],
  asset_name: ["name", "asset", "item", "item_name", "title"],
  category: ["asset_category", "group", "type"],
  balance_class: ["classification", "class", "current_non_current", "bs_class"],
  description: ["details", "specs", "specification"],
  serial_number: ["serial", "serial_no", "sn", "vin"],
  tag_number: ["asset_tag", "barcode", "label"],
  manufacturer_model: ["brand_model", "model", "make_model", "manufacturer"],
  location: ["site", "office", "branch", "room"],
  custodian_name: ["custodian", "assigned_to", "holder", "employee", "owner"],
  supplier_name: ["supplier", "vendor", "purchased_from"],
  invoice_ref: ["invoice", "invoice_no", "receipt_no", "po_number"],
  acquisition_date: ["purchase_date", "date_acquired", "bought_on", "date"],
  in_service_date: ["service_date", "commissioned_date"],
  currency: ["ccy", "curr"],
  exchange_rate: ["fx_rate", "rate"],
  purchase_cost: ["cost", "original_cost", "amount", "price", "value"],
  reporting_cost: ["usd_cost", "base_cost"],
  residual_value: ["salvage_value", "scrap_value", "residual"],
  useful_life_months: ["life_months", "useful_life", "months"],
  depreciation_method: ["depr_method", "method"],
  annual_depr_rate: ["depr_rate", "rate_pct"],
  opening_acc_depreciation: ["opening_depr", "opening_accumulated_depreciation"],
  accumulated_depreciation: ["acc_depr", "acc_depreciation", "total_depreciation"],
  condition: ["state", "physical_condition"],
  warranty_expiry: ["warranty", "warranty_end"],
  insurance_ref: ["insurance", "policy_no"],
  status: ["asset_status"],
  notes: ["remarks", "comments"],
};
