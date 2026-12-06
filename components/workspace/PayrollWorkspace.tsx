"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Users,
  Plus,
  Download,
  Upload,
  FileSpreadsheet,
  Printer,
  Mail,
  MessageCircle,
  CheckCircle2,
  ShieldCheck,
  BookOpenCheck,
  Link2,
  Trash2,
  Edit3,
  FileCode2,
  FileText,
  Calendar,
  Loader2,
  X,
  ArrowUpRight,
  KeyRound,
  Send,
  RotateCcw,
  Ban,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { DocumentBrand } from "@/lib/documents/brand";
import {
  buildShareText,
  downloadCsv,
  downloadHtmlDocument,
  downloadJson,
  downloadTsv,
  downloadXlsx,
  downloadXml,
  openPrintableDocument,
  shareViaEmail,
  shareViaWhatsApp,
  type PrintableDocument,
} from "@/lib/documents/export";
import {
  EMPLOYEE_CSV_ALIASES,
  PAYROLL_ITEM_CSV_ALIASES,
  cleanBooleanInput,
  cleanNumericInput,
  mapCsvToObjects,
} from "@/lib/documents/csv-import";
import { fmtMoney, isCashLikeAccount, roundHalfUp, type AccountRow } from "@/lib/accounting/engine";
import {
  ROLE_CATALOG,
  ROLE_CATEGORY_LABELS,
  roleLabel,
  type RoleCategory,
} from "@/lib/constants/roles";
import type { Role } from "@/lib/types";
import ModuleHeading from "./ModuleHeading";

type Row = Record<string, any>;

type Props = {
  role: string;
  isOwner: boolean;
  canReadAccounting: boolean;
  brand: DocumentBrand;
  config: Row;
  accounts: AccountRow[];
  journals: Row[];
  employees: Row[];
  runs: Row[];
  items: Row[];
  profiles: Row[];
  error?: string | null;
};

const DEPARTMENTS = [
  "Executive & Management",
  "Academic & Tutoring",
  "Research & Editing",
  "Finance & Accounting",
  "Operations",
  "Student Support",
  "Marketing & Growth",
  "Content & Media",
  "Human Resources",
  "IT & Systems",
  "Compliance & Quality",
];

const EMPLOYMENT_TYPES = [
  ["full_time", "Full-Time Permanent"],
  ["part_time", "Part-Time"],
  ["contract", "Fixed-Term Contract"],
  ["intern", "Intern / Graduate Trainee"],
  ["tutor_commission", "Tutor / Specialist (Commission)"],
  ["director_partner", "Director / Partner Draw"],
] as const;

const PAYMENT_METHODS = [
  ["bank_transfer", "Bank Transfer (RTGS / ZIPIT / Nostro)"],
  ["ecocash", "EcoCash Mobile Wallet"],
  ["innbucks", "InnBucks Wallet"],
  ["onemoney", "OneMoney Wallet"],
  ["mukuru", "Mukuru"],
  ["wise", "Wise"],
  ["paypal", "PayPal"],
  ["cash", "Cash"],
  ["other", "Other"],
] as const;

const ROLE_CATEGORIES: RoleCategory[] = [
  "leadership",
  "employees",
  "academic",
  "external",
];

function statusBadge(s: string) {
  if (s === "paid" || s === "active" || s === "posted") return "badge";
  if (s === "approved" || s === "reviewed" || s === "on_leave") return "badge blue";
  if (s === "draft" || s === "pending") return "badge amber";
  if (s === "voided" || s === "terminated" || s === "suspended" || s === "held") return "badge red";
  return "badge neutral";
}

function emptyEmployee(defaultCurrency: string): Row {
  return {
    id: "",
    employee_code: "",
    full_name: "",
    preferred_name: "",
    email: "",
    phone_country_code: "+263",
    phone: "",
    whatsapp_number: "",
    date_of_birth: "",
    gender: "",
    nationality: "Zimbabwean",
    national_id_number: "",
    passport_number: "",
    tax_id_number: "",
    nssa_number: "",
    residential_address: "",
    city: "Harare",
    country: "Zimbabwe",
    emergency_contact_name: "",
    emergency_contact_relationship: "",
    emergency_contact_phone: "",
    department: "Operations",
    job_title: "",
    employment_type: "full_time",
    assigned_role: "employee",
    start_date: new Date().toISOString().slice(0, 10),
    probation_end_date: "",
    end_date: "",
    status: "active",
    work_location: "Harare / Hybrid",
    reporting_to: "",
    pay_frequency: "monthly",
    pay_currency: defaultCurrency,
    base_salary: "0",
    housing_allowance: "0",
    transport_allowance: "0",
    other_allowance: "0",
    default_bonus: "0",
    overtime_hourly_rate: "0",
    tax_exempt: false,
    paye_rate: "0",
    paye_fixed: "0",
    apply_aids_levy: true,
    aids_levy_rate: "3",
    nssa_employee_rate: "4.5",
    nssa_employer_rate: "4.5",
    nssa_ceiling: "700",
    medical_aid_employee: "0",
    medical_aid_employer: "0",
    pension_employee_rate: "0",
    pension_employer_rate: "0",
    loan_deduction: "0",
    other_deduction: "0",
    payment_method: "bank_transfer",
    bank_name: "POSB",
    bank_branch: "",
    bank_account_name: "",
    bank_account_number: "",
    bank_swift_iban: "",
    mobile_money_number: "",
    notes: "",
  };
}

function previewEmployeeCompensation(e: Row) {
  const num = (v: unknown) => Math.max(0, Number(v || 0) || 0);
  const basic = num(e.base_salary);
  const allowances = num(e.housing_allowance) + num(e.transport_allowance) + num(e.other_allowance);
  const bonus = num(e.default_bonus);
  const gross = roundHalfUp(basic + allowances + bonus, 2);
  const cap = num(e.nssa_ceiling);
  const nssaBase = cap > 0 ? Math.min(basic, cap) : basic;
  const nssaEe = roundHalfUp((nssaBase * num(e.nssa_employee_rate)) / 100, 2);
  const nssaEr = roundHalfUp((nssaBase * num(e.nssa_employer_rate)) / 100, 2);
  const penEe = roundHalfUp((basic * num(e.pension_employee_rate)) / 100, 2);
  const penEr = roundHalfUp((basic * num(e.pension_employer_rate)) / 100, 2);
  let paye = 0;
  let aids = 0;
  if (!e.tax_exempt) {
    paye =
      num(e.paye_fixed) > 0
        ? roundHalfUp(num(e.paye_fixed), 2)
        : roundHalfUp((Math.max(0, gross - nssaEe - penEe) * num(e.paye_rate)) / 100, 2);
    aids = e.apply_aids_levy ? roundHalfUp((paye * num(e.aids_levy_rate)) / 100, 2) : 0;
  }
  const ded = roundHalfUp(
    paye + aids + nssaEe + num(e.medical_aid_employee) + penEe + num(e.loan_deduction) + num(e.other_deduction),
    2,
  );
  const net = roundHalfUp(gross - ded, 2);
  const er = roundHalfUp(nssaEr + num(e.medical_aid_employer) + penEr, 2);
  const ctc = roundHalfUp(gross + er, 2);
  return { gross, paye, aids, nssaEe, nssaEr, penEe, penEr, ded, net, er, ctc };
}

export default function PayrollWorkspace({
  isOwner,
  canReadAccounting,
  brand,
  config,
  accounts,
  journals,
  employees,
  runs,
  items,
  profiles,
  error,
}: Props) {
  const router = useRouter();
  const repCur = String(config.reporting_currency || "USD").toUpperCase();
  const txCurrencies: string[] = Array.isArray(config.transaction_currencies) && config.transaction_currencies.length
    ? config.transaction_currencies.map((c: string) => String(c).toUpperCase())
    : [repCur, "ZWG"];
  const stamp = new Date().toISOString().slice(0, 10);
  const currentMonth = stamp.slice(0, 7);

  const [tab, setTab] = useState<"runs" | "employees" | "io">("runs");
  const [selectedRunId, setSelectedRunId] = useState<string>(runs[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");

  // Employee filters & modal
  const [empSearch, setEmpSearch] = useState("");
  const [empStatusFilter, setEmpStatusFilter] = useState("all");
  const [empDeptFilter, setEmpDeptFilter] = useState("all");
  const [editEmp, setEditEmp] = useState<Row | null>(null);
  const [linkEmp, setLinkEmp] = useState<Row | null>(null);
  const [linkProfileId, setLinkProfileId] = useState("");
  const [linkRole, setLinkRole] = useState<Role>("employee");
  const [linkSuspend, setLinkSuspend] = useState(false);

  // Create monthly run modal
  const [newRunOpen, setNewRunOpen] = useState(false);
  const [nrMonth, setNrMonth] = useState(currentMonth);
  const [nrCurrency, setNrCurrency] = useState(repCur);
  const [nrPayDate, setNrPayDate] = useState(stamp);
  const [nrTitle, setNrTitle] = useState("");
  const [nrFxRate, setNrFxRate] = useState("1");
  const [nrFxQuote, setNrFxQuote] = useState<"tx_per_reporting" | "reporting_per_tx">("tx_per_reporting");
  const [nrFxSource, setNrFxSource] = useState("RBZ official daily interbank mid-rate");
  const [nrIncludeStaff, setNrIncludeStaff] = useState(true);
  const [nrNotes, setNrNotes] = useState("");

  // Edit payslip line modal
  const [editItem, setEditItem] = useState<Row | null>(null);

  // GL Journal posting modals
  const activeAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.is_active && a.is_reviewed)
        .sort((a, b) => a.account_code.localeCompare(b.account_code, undefined, { numeric: true })),
    [accounts],
  );
  const expenseAccounts = useMemo(() => activeAccounts.filter((a) => a.classification === "expense"), [activeAccounts]);
  const liabilityAccounts = useMemo(() => activeAccounts.filter((a) => a.classification === "liability"), [activeAccounts]);
  const cashAccounts = useMemo(() => activeAccounts.filter((a) => isCashLikeAccount(a)), [activeAccounts]);

  const [accrualModalOpen, setAccrualModalOpen] = useState(false);
  const [glSalExp, setGlSalExp] = useState("");
  const [glAllowExp, setGlAllowExp] = useState("");
  const [glErExp, setGlErExp] = useState("");
  const [glNetLiab, setGlNetLiab] = useState("");
  const [glPayeLiab, setGlPayeLiab] = useState("");
  const [glNssaLiab, setGlNssaLiab] = useState("");
  const [glOthLiab, setGlOthLiab] = useState("");

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payCashAcct, setPayCashAcct] = useState("");
  const [payDate, setPayDate] = useState(stamp);
  const [payRef, setPayRef] = useState("");

  // CSV Import state
  const [empImportText, setEmpImportText] = useState("");
  const [itemImportText, setItemImportText] = useState("");
  const [importTargetRunId, setImportTargetRunId] = useState(
    runs.find((r) => ["draft", "reviewed"].includes(r.status))?.id || "",
  );

  const selectedRun = useMemo(
    () => runs.find((r) => r.id === selectedRunId) || runs[0] || null,
    [runs, selectedRunId],
  );
  const runItems = useMemo(
    () => (selectedRun ? items.filter((i) => i.payroll_run_id === selectedRun.id) : []),
    [items, selectedRun],
  );
  const journalMap = useMemo(() => new Map(journals.map((j) => [j.id, j])), [journals]);
  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (empStatusFilter !== "all" && e.status !== empStatusFilter) return false;
      if (empDeptFilter !== "all" && e.department !== empDeptFilter) return false;
      if (!q) return true;
      return [e.employee_code, e.full_name, e.email, e.job_title, e.department, e.national_id_number, e.assigned_role]
        .some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [employees, empSearch, empStatusFilter, empDeptFilter]);

  const activeStaffCount = employees.filter((e) => e.status === "active").length;
  const linkedStaffCount = employees.filter((e) => Boolean(e.profile_id)).length;
  const estMonthlyGross = employees
    .filter((e) => e.status === "active" && String(e.pay_currency).toUpperCase() === repCur)
    .reduce((s, e) => s + previewEmployeeCompensation(e).gross, 0);
  const ytdNetPaid = runs
    .filter((r) => r.status === "paid" || r.status === "posted")
    .reduce((s, r) => s + Number(r.reporting_total_net || r.total_net || 0), 0);

  async function runRpc(fn: string, params: Record<string, any>, successMessage: string) {
    setBusy(true);
    setErrMsg("");
    setStatusMsg("");
    try {
      const supabase = createClient();
      const { data, error: rpcErr } = await supabase.rpc(fn, params);
      if (rpcErr) {
        setErrMsg(rpcErr.message);
        return { ok: false, data: null };
      }
      setStatusMsg(successMessage);
      router.refresh();
      return { ok: true, data };
    } catch (e: any) {
      setErrMsg(e?.message || "Unexpected error while executing request.");
      return { ok: false, data: null };
    } finally {
      setBusy(false);
    }
  }

  function autoPickGlAccounts() {
    const pick = (list: AccountRow[], rx: RegExp) => list.find((a) => rx.test(a.account_name.toLowerCase()))?.id || list[0]?.id || "";
    setGlSalExp(selectedRun?.salary_expense_account_id || pick(expenseAccounts, /salar|basic wage|payroll/));
    setGlAllowExp(selectedRun?.allowance_expense_account_id || pick(expenseAccounts, /allowance/));
    setGlErExp(selectedRun?.employer_contrib_expense_account_id || pick(expenseAccounts, /employer nssa|statutory|employer/));
    setGlNetLiab(selectedRun?.net_pay_liability_account_id || pick(liabilityAccounts, /net salar|wages payable|payroll payable/));
    setGlPayeLiab(selectedRun?.paye_liability_account_id || pick(liabilityAccounts, /paye|withholding/));
    setGlNssaLiab(selectedRun?.nssa_liability_account_id || pick(liabilityAccounts, /nssa/));
    setGlOthLiab(selectedRun?.other_deductions_liability_account_id || pick(liabilityAccounts, /medical aid|pension|other deduction/));
    setAccrualModalOpen(true);
  }

  // --- EXPORT BUILDERS (ALL FORMATS!) ---
  function buildPayslipDoc(run: Row, item: Row): PrintableDocument {
    const c = run.currency || repCur;
    const earningsRows: (string | number)[][] = [
      ["Basic Salary", Number(item.basic_salary || 0)],
      ...(Number(item.housing_allowance || 0) > 0 ? [["Housing Allowance", Number(item.housing_allowance)]] : []),
      ...(Number(item.transport_allowance || 0) > 0 ? [["Transport Allowance", Number(item.transport_allowance)]] : []),
      ...(Number(item.other_allowance || 0) > 0 ? [["Other Recurring Allowances", Number(item.other_allowance)]] : []),
      ...(Number(item.overtime_pay || 0) > 0 ? [[`Overtime Pay (${item.overtime_hours || 0} hrs)`, Number(item.overtime_pay)]] : []),
      ...(Number(item.bonus || 0) > 0 ? [["Performance / Period Bonus", Number(item.bonus)]] : []),
      ...(Number(item.commission || 0) > 0 ? [["Commission", Number(item.commission)]] : []),
      ...(Number(item.reimbursements || 0) > 0 ? [["Reimbursements / Arrears", Number(item.reimbursements)]] : []),
    ];
    const deductionRows: (string | number)[][] = [
      ...(Number(item.paye_tax || 0) > 0 ? [["PAYE Income Tax (ZIMRA)", Number(item.paye_tax)]] : []),
      ...(Number(item.aids_levy || 0) > 0 ? [["AIDS Levy (3% of PAYE)", Number(item.aids_levy)]] : []),
      ...(Number(item.nssa_employee || 0) > 0 ? [["NSSA Social Security (Employee)", Number(item.nssa_employee)]] : []),
      ...(Number(item.medical_aid_employee || 0) > 0 ? [["Medical Aid (Employee)", Number(item.medical_aid_employee)]] : []),
      ...(Number(item.pension_employee || 0) > 0 ? [["Pension Fund (Employee)", Number(item.pension_employee)]] : []),
      ...(Number(item.loan_deduction || 0) > 0 ? [["Staff Loan Recovery", Number(item.loan_deduction)]] : []),
      ...(Number(item.unpaid_leave_deduction || 0) > 0 ? [["Unpaid Leave / Absence", Number(item.unpaid_leave_deduction)]] : []),
      ...(Number(item.other_deduction || 0) > 0 ? [["Other Deductions", Number(item.other_deduction)]] : []),
    ];
    if (!deductionRows.length) deductionRows.push(["No deductions for this period", 0]);

    return {
      filename: `payslip-${item.payslip_no || item.employee_code}-${run.period_month}`,
      badge: "CONFIDENTIAL PAYSLIP",
      title: `Employee Payslip — ${run.period_month}`,
      subtitle: `${run.title} · Pay Period: ${run.period_start} to ${run.period_end}`,
      documentNo: item.payslip_no || `${run.run_code}-${item.employee_code}`,
      status: item.payment_status || run.status,
      brand,
      meta: [
        { label: "Employee Name", value: item.full_name },
        { label: "Employee Code", value: item.employee_code },
        { label: "Department / Role", value: `${item.department || "—"} · ${item.job_title || "—"}` },
        { label: "Pay Date", value: run.pay_date },
        { label: "National ID", value: item.national_id_number || "Not supplied" },
        { label: "TIN / NSSA No.", value: `${item.tax_id_number || "—"} / ${item.nssa_number || "—"}` },
        { label: "Days Worked", value: `${item.days_worked ?? 22} / ${item.standard_days ?? 22} days` },
        { label: "Payment Channel", value: `${String(item.payment_method || "bank_transfer").replace(/_/g, " ")} ${item.bank_name ? `· ${item.bank_name}` : ""} ${item.bank_account_number || item.mobile_money_number || ""}`.trim() },
      ],
      highlightAmount: {
        label: "NET TAKE-HOME PAY",
        value: `${c} ${fmtMoney(Number(item.net_pay || 0))}`,
        note: `Gross ${c} ${fmtMoney(Number(item.gross_pay || 0))} − Deductions ${c} ${fmtMoney(Number(item.total_deductions || 0))} · Employer Contrib. ${c} ${fmtMoney(Number(item.total_employer_contrib || 0))}`,
      },
      tables: [
        {
          caption: `Earnings (${c})`,
          headers: ["Description", `Amount (${c})`],
          rows: earningsRows,
          numericColumns: [1],
          totalsRow: ["Total Gross Pay", fmtMoney(Number(item.gross_pay || 0))],
        },
        {
          caption: `Statutory & Voluntary Deductions (${c})`,
          headers: ["Description", `Amount (${c})`],
          rows: deductionRows,
          numericColumns: [1],
          totalsRow: ["Total Deductions", fmtMoney(Number(item.total_deductions || 0))],
        },
        {
          caption: `Employer Statutory & Benefit Contributions (Not deducted from Net Pay · ${c})`,
          headers: ["Contribution", `Employer Share (${c})`],
          rows: [
            ["NSSA Social Security (Employer)", Number(item.nssa_employer || 0)],
            ["Medical Aid (Employer)", Number(item.medical_aid_employer || 0)],
            ["Pension Fund (Employer)", Number(item.pension_employer || 0)],
          ],
          numericColumns: [1],
          totalsRow: ["Total Cost to Company (Gross + Employer)", fmtMoney(Number(item.cost_to_company || 0))],
        },
      ],
      notes: item.notes ? [item.notes] : ["Retain this payslip for your personal tax and banking records. Issued strictly in confidence."],
      signatures: [
        { label: "Prepared By (Finance / HR)", value: "________________________" },
        { label: "Authorised By (Managing Partner)", value: "________________________" },
        { label: "Employee Acknowledgement", value: "________________________" },
      ],
    };
  }

  function exportPayrollRun(
    run: Row,
    lines: Row[],
    fmt: "pdf" | "batch_pdf" | "xlsx" | "csv" | "bank_csv" | "statutory_csv" | "tsv" | "json" | "xml" | "html" | "email" | "whatsapp",
  ) {
    const c = run.currency || repCur;
    const base = `asp-payroll-${run.run_code.toLowerCase()}`;
    const headers = [
      "Payslip No", "Code", "Employee Name", "Email", "Department", "Job Title",
      "National ID", "TIN", "NSSA No", "Days Worked",
      "Basic", "Housing", "Transport", "Other Allow", "OT Hrs", "OT Pay",
      "Bonus", "Commission", "Reimb", "Gross Pay",
      "PAYE", "AIDS Levy", "NSSA (EE)", "Medical (EE)", "Pension (EE)",
      "Loan", "Unpaid Leave", "Other Ded", "Total Deductions", "Net Pay",
      "NSSA (ER)", "Medical (ER)", "Pension (ER)", "Total Employer", "Cost to Company",
      "Pay Method", "Bank", "Account No", "Mobile Money", "Pay Status", "Ref",
    ];
    const rows = lines.map((i) => [
      i.payslip_no, i.employee_code, i.full_name, i.email || "", i.department || "", i.job_title || "",
      i.national_id_number || "", i.tax_id_number || "", i.nssa_number || "", Number(i.days_worked || 0),
      Number(i.basic_salary || 0), Number(i.housing_allowance || 0), Number(i.transport_allowance || 0),
      Number(i.other_allowance || 0), Number(i.overtime_hours || 0), Number(i.overtime_pay || 0),
      Number(i.bonus || 0), Number(i.commission || 0), Number(i.reimbursements || 0), Number(i.gross_pay || 0),
      Number(i.paye_tax || 0), Number(i.aids_levy || 0), Number(i.nssa_employee || 0),
      Number(i.medical_aid_employee || 0), Number(i.pension_employee || 0),
      Number(i.loan_deduction || 0), Number(i.unpaid_leave_deduction || 0), Number(i.other_deduction || 0),
      Number(i.total_deductions || 0), Number(i.net_pay || 0),
      Number(i.nssa_employer || 0), Number(i.medical_aid_employer || 0), Number(i.pension_employer || 0),
      Number(i.total_employer_contrib || 0), Number(i.cost_to_company || 0),
      i.payment_method || "", i.bank_name || "", i.bank_account_number || "", i.mobile_money_number || "",
      i.payment_status || "", i.payment_ref || "",
    ]);

    const bankHeaders = ["Beneficiary Name", "Employee Code", "Payment Method", "Bank Name", "Account Holder", "Account / Wallet Number", "Currency", "Net Amount", "Payment Reference"];
    const bankRows = lines.map((i) => [
      i.full_name, i.employee_code, i.payment_method || "bank_transfer", i.bank_name || "",
      i.bank_account_name || i.full_name, i.bank_account_number || i.mobile_money_number || "",
      c, Number(i.net_pay || 0), `${run.run_code}-${i.employee_code}`,
    ]);

    const statHeaders = ["Employee Code", "Employee Name", "National ID", "ZIMRA TIN", "NSSA No", "Gross Pay", "PAYE Tax", "AIDS Levy (3%)", "Total ZIMRA", "NSSA (EE)", "NSSA (ER)", "Total NSSA"];
    const statRows = lines.map((i) => [
      i.employee_code, i.full_name, i.national_id_number || "", i.tax_id_number || "", i.nssa_number || "",
      Number(i.gross_pay || 0), Number(i.paye_tax || 0), Number(i.aids_levy || 0),
      roundHalfUp(Number(i.paye_tax || 0) + Number(i.aids_levy || 0), 2),
      Number(i.nssa_employee || 0), Number(i.nssa_employer || 0),
      roundHalfUp(Number(i.nssa_employee || 0) + Number(i.nssa_employer || 0), 2),
    ]);

    const registerDoc: PrintableDocument = {
      filename: base,
      badge: "PAYROLL REGISTER",
      title: run.title,
      subtitle: `Run ${run.run_code} · Period ${run.period_start} to ${run.period_end} · Pay Date ${run.pay_date} · Currency ${c}`,
      documentNo: run.run_code,
      status: run.status,
      brand,
      meta: [
        { label: "Employees", value: String(run.employee_count || lines.length) },
        { label: "Total Gross Pay", value: `${c} ${fmtMoney(Number(run.total_gross || 0))}` },
        { label: "Total Deductions", value: `${c} ${fmtMoney(Number(run.total_deductions || 0))}` },
        { label: "ZIMRA (PAYE + AIDS)", value: `${c} ${fmtMoney(Number(run.total_paye || 0) + Number(run.total_aids_levy || 0))}` },
        { label: "NSSA (EE + ER)", value: `${c} ${fmtMoney(Number(run.total_nssa_employee || 0) + Number(run.total_nssa_employer || 0))}` },
        { label: "Cost to Company", value: `${c} ${fmtMoney(Number(run.total_cost_to_company || 0))}` },
      ],
      highlightAmount: {
        label: "Total Net Salaries Payable",
        value: `${c} ${fmtMoney(Number(run.total_net || 0))}`,
        note: run.currency !== run.reporting_currency
          ? `Translated ${run.reporting_currency} ${fmtMoney(Number(run.reporting_total_net || 0))} @ ${run.exchange_rate} (${run.fx_rate_source || "spot"})`
          : `Reporting currency ${run.reporting_currency || repCur} · Status: ${String(run.status).toUpperCase()}`,
      },
      tables: [
        {
          caption: `Monthly Payroll Summary Schedule (${lines.length} staff)`,
          headers: ["Code", "Name", "Department", "Basic", "Allow / OT", "Gross", "PAYE+AIDS", "NSSA EE", "Other Ded", "Net Pay", "Employer", "CTC"],
          rows: lines.map((i) => [
            i.employee_code, i.full_name, i.department || "",
            Number(i.basic_salary || 0),
            roundHalfUp(Number(i.housing_allowance || 0) + Number(i.transport_allowance || 0) + Number(i.other_allowance || 0) + Number(i.overtime_pay || 0) + Number(i.bonus || 0) + Number(i.commission || 0) + Number(i.reimbursements || 0), 2),
            Number(i.gross_pay || 0),
            roundHalfUp(Number(i.paye_tax || 0) + Number(i.aids_levy || 0), 2),
            Number(i.nssa_employee || 0),
            roundHalfUp(Number(i.medical_aid_employee || 0) + Number(i.pension_employee || 0) + Number(i.loan_deduction || 0) + Number(i.unpaid_leave_deduction || 0) + Number(i.other_deduction || 0), 2),
            Number(i.net_pay || 0),
            Number(i.total_employer_contrib || 0),
            Number(i.cost_to_company || 0),
          ]),
          numericColumns: [3, 4, 5, 6, 7, 8, 9, 10, 11],
          totalsRow: [
            "", "TOTALS", `${lines.length} staff`,
            fmtMoney(Number(run.total_basic || 0)),
            fmtMoney(Number(run.total_allowances || 0) + Number(run.total_overtime_bonus || 0)),
            fmtMoney(Number(run.total_gross || 0)),
            fmtMoney(Number(run.total_paye || 0) + Number(run.total_aids_levy || 0)),
            fmtMoney(Number(run.total_nssa_employee || 0)),
            fmtMoney(Number(run.total_medical_employee || 0) + Number(run.total_pension_employee || 0) + Number(run.total_other_deductions || 0)),
            fmtMoney(Number(run.total_net || 0)),
            fmtMoney(Number(run.total_employer_cost || 0)),
            fmtMoney(Number(run.total_cost_to_company || 0)),
          ],
        },
        {
          caption: "Bank & Mobile-Money Disbursement Schedule",
          headers: bankHeaders,
          rows: bankRows,
          numericColumns: [7],
          totalsRow: ["", "", "", "", "", "", c, fmtMoney(Number(run.total_net || 0)), ""],
        },
      ],
      signatures: [
        { label: "Prepared By (Finance / HR)", value: "________________________" },
        { label: "Approved By (Partner / Owner)", value: "________________________" },
        { label: "Executed By (GL Sign-Off)", value: "________________________" },
      ],
    };

    if (fmt === "csv") downloadCsv(base, headers, rows);
    else if (fmt === "bank_csv") downloadCsv(`${base}-bank-payout`, bankHeaders, bankRows);
    else if (fmt === "statutory_csv") downloadCsv(`${base}-statutory-zimra-nssa`, statHeaders, statRows);
    else if (fmt === "tsv") downloadTsv(base, headers, rows);
    else if (fmt === "json") downloadJson(base, { run, items: lines });
    else if (fmt === "xml") downloadXml(base, "payroll_run", lines, { run_code: run.run_code, period_month: run.period_month, currency: c, total_net: String(run.total_net) });
    else if (fmt === "html") downloadHtmlDocument(registerDoc);
    else if (fmt === "pdf") openPrintableDocument(registerDoc);
    else if (fmt === "batch_pdf") {
      openPrintableDocument({
        ...registerDoc,
        filename: `${base}-all-payslips`,
        badge: "BATCH PAYSLIPS PACK",
        title: `All Employee Payslips — ${run.period_month}`,
        tables: lines.map((i) => ({
          caption: `${i.payslip_no} · ${i.full_name} (${i.employee_code}) · ${i.job_title || ""} · Net Pay: ${c} ${fmtMoney(Number(i.net_pay || 0))}`,
          headers: ["Component", "Earnings", "Deductions", "Employer"],
          rows: [
            ["Basic Salary", Number(i.basic_salary || 0), 0, 0],
            ["Housing / Transport / Other Allowances", roundHalfUp(Number(i.housing_allowance || 0) + Number(i.transport_allowance || 0) + Number(i.other_allowance || 0), 2), 0, 0],
            ["Overtime / Bonus / Commission / Reimb.", roundHalfUp(Number(i.overtime_pay || 0) + Number(i.bonus || 0) + Number(i.commission || 0) + Number(i.reimbursements || 0), 2), 0, 0],
            ["PAYE Income Tax & AIDS Levy (ZIMRA)", 0, roundHalfUp(Number(i.paye_tax || 0) + Number(i.aids_levy || 0), 2), 0],
            ["NSSA Social Security", 0, Number(i.nssa_employee || 0), Number(i.nssa_employer || 0)],
            ["Medical Aid & Pension", 0, roundHalfUp(Number(i.medical_aid_employee || 0) + Number(i.pension_employee || 0), 2), roundHalfUp(Number(i.medical_aid_employer || 0) + Number(i.pension_employer || 0), 2)],
            ["Loans, Unpaid Leave & Other Deductions", 0, roundHalfUp(Number(i.loan_deduction || 0) + Number(i.unpaid_leave_deduction || 0) + Number(i.other_deduction || 0), 2), 0],
          ],
          numericColumns: [1, 2, 3],
          totalsRow: [
            `Payout: ${i.payment_method || "bank"} ${i.bank_account_number || i.mobile_money_number || ""}`.trim(),
            fmtMoney(Number(i.gross_pay || 0)),
            fmtMoney(Number(i.total_deductions || 0)),
            fmtMoney(Number(i.total_employer_contrib || 0)),
          ],
        })),
      });
    } else if (fmt === "xlsx") {
      downloadXlsx(base, [
        {
          name: "Executive Summary",
          title: `${brand.name} — ${run.title}`,
          subtitle: `Run ${run.run_code} · Period ${run.period_start} to ${run.period_end} · Status: ${String(run.status).toUpperCase()}`,
          headers: ["Metric", `Amount (${c})`, "Notes"],
          rows: [
            ["Employee Headcount", lines.length, "Paid staff included in run"],
            ["Basic Salaries", Number(run.total_basic || 0), ""],
            ["Total Allowances", Number(run.total_allowances || 0), "Housing, transport & other"],
            ["Overtime, Bonuses & Reimbursements", Number(run.total_overtime_bonus || 0), ""],
            ["Total Gross Pay", Number(run.total_gross || 0), "Sum of earnings"],
            ["PAYE Income Tax (ZIMRA)", Number(run.total_paye || 0), "Employee withholding"],
            ["AIDS Levy (ZIMRA 3%)", Number(run.total_aids_levy || 0), "3% of PAYE"],
            ["NSSA Employee", Number(run.total_nssa_employee || 0), "Social security"],
            ["Medical Aid Employee", Number(run.total_medical_employee || 0), ""],
            ["Pension Employee", Number(run.total_pension_employee || 0), ""],
            ["Loans, Unpaid Leave & Other", Number(run.total_other_deductions || 0), ""],
            ["Total Deductions", Number(run.total_deductions || 0), ""],
            ["TOTAL NET SALARIES PAYABLE", Number(run.total_net || 0), "Bank / wallet payout total"],
            ["NSSA Employer", Number(run.total_nssa_employer || 0), "Above-gross statutory cost"],
            ["Medical Aid Employer", Number(run.total_medical_employer || 0), ""],
            ["Pension Employer", Number(run.total_pension_employer || 0), ""],
            ["Total Employer Contributions", Number(run.total_employer_cost || 0), ""],
            ["TOTAL COST TO COMPANY", Number(run.total_cost_to_company || 0), "Gross + Employer contributions"],
          ],
          numericColumns: [1],
        },
        {
          name: "Payroll Register",
          title: `Detailed Payroll Register — ${run.run_code} (${c})`,
          subtitle: `Pay Date ${run.pay_date}`,
          headers,
          rows,
          numericColumns: Array.from({ length: 26 }, (_, idx) => idx + 9),
        },
        {
          name: "Bank Payout Batch",
          title: `Bank & Mobile-Money Payout Batch — ${run.run_code}`,
          subtitle: `Currency ${c} · Total Net ${fmtMoney(Number(run.total_net || 0))}`,
          headers: bankHeaders,
          rows: bankRows,
          totalsRow: ["", "", "", "", "", "TOTAL PAYOUT", c, Number(run.total_net || 0), ""],
          numericColumns: [7],
        },
        {
          name: "Statutory Return",
          title: `ZIMRA PAYE / AIDS Levy & NSSA Return — ${run.period_month}`,
          subtitle: `Run ${run.run_code} · Currency ${c}`,
          headers: statHeaders,
          rows: statRows,
          totalsRow: [
            "", "TOTALS", "", "", "",
            Number(run.total_gross || 0),
            Number(run.total_paye || 0),
            Number(run.total_aids_levy || 0),
            roundHalfUp(Number(run.total_paye || 0) + Number(run.total_aids_levy || 0), 2),
            Number(run.total_nssa_employee || 0),
            Number(run.total_nssa_employer || 0),
            roundHalfUp(Number(run.total_nssa_employee || 0) + Number(run.total_nssa_employer || 0), 2),
          ],
          numericColumns: [5, 6, 7, 8, 9, 10, 11],
        },
      ]);
    } else {
      const text = buildShareText({
        brand,
        docLabel: "Monthly Payroll Summary",
        documentNo: run.run_code,
        lines: [
          ["Period", `${run.period_month} (Pay Date: ${run.pay_date})`],
          ["Status", String(run.status).toUpperCase()],
          ["Employees", String(lines.length)],
          ["Total Gross", `${c} ${fmtMoney(Number(run.total_gross || 0))}`],
          ["Total Deductions", `${c} ${fmtMoney(Number(run.total_deductions || 0))}`],
          ["Net Salaries Payable", `${c} ${fmtMoney(Number(run.total_net || 0))}`],
          ["Employer Contributions", `${c} ${fmtMoney(Number(run.total_employer_cost || 0))}`],
          ["Total Cost to Company", `${c} ${fmtMoney(Number(run.total_cost_to_company || 0))}`],
        ],
      });
      if (fmt === "email") shareViaEmail(`${brand.name} — ${run.title}`, text);
      else shareViaWhatsApp(text);
    }
  }

  function exportEmployees(fmt: "pdf" | "xlsx" | "csv" | "tsv" | "json" | "xml" | "html") {
    const headers = [
      "employee_code", "full_name", "email", "phone", "whatsapp_number",
      "national_id_number", "tax_id_number", "nssa_number", "date_of_birth", "gender", "nationality",
      "residential_address", "city", "country", "emergency_contact_name", "emergency_contact_relationship", "emergency_contact_phone",
      "department", "job_title", "employment_type", "assigned_role", "account_linked", "start_date", "status",
      "pay_frequency", "pay_currency", "base_salary", "housing_allowance", "transport_allowance", "other_allowance", "default_bonus", "overtime_hourly_rate",
      "tax_exempt", "paye_rate", "paye_fixed", "apply_aids_levy", "aids_levy_rate",
      "nssa_employee_rate", "nssa_employer_rate", "nssa_ceiling",
      "medical_aid_employee", "medical_aid_employer", "pension_employee_rate", "pension_employer_rate", "loan_deduction", "other_deduction",
      "payment_method", "bank_name", "bank_branch", "bank_account_name", "bank_account_number", "mobile_money_number", "notes",
    ];
    const rows = employees.map((e) => [
      e.employee_code, e.full_name, e.email, e.phone || "", e.whatsapp_number || "",
      e.national_id_number || "", e.tax_id_number || "", e.nssa_number || "", e.date_of_birth || "", e.gender || "", e.nationality || "",
      e.residential_address || "", e.city || "", e.country || "", e.emergency_contact_name || "", e.emergency_contact_relationship || "", e.emergency_contact_phone || "",
      e.department, e.job_title, e.employment_type, e.assigned_role, e.profile_id ? "Yes" : "No", e.start_date, e.status,
      e.pay_frequency, e.pay_currency, Number(e.base_salary || 0), Number(e.housing_allowance || 0), Number(e.transport_allowance || 0), Number(e.other_allowance || 0), Number(e.default_bonus || 0), Number(e.overtime_hourly_rate || 0),
      Boolean(e.tax_exempt), Number(e.paye_rate || 0), Number(e.paye_fixed || 0), Boolean(e.apply_aids_levy), Number(e.aids_levy_rate || 0),
      Number(e.nssa_employee_rate || 0), Number(e.nssa_employer_rate || 0), Number(e.nssa_ceiling || 0),
      Number(e.medical_aid_employee || 0), Number(e.medical_aid_employer || 0), Number(e.pension_employee_rate || 0), Number(e.pension_employer_rate || 0), Number(e.loan_deduction || 0), Number(e.other_deduction || 0),
      e.payment_method, e.bank_name || "", e.bank_branch || "", e.bank_account_name || "", e.bank_account_number || "", e.mobile_money_number || "", e.notes || "",
    ]);
    const base = `asp-employee-register-${stamp}`;
    const doc: PrintableDocument = {
      filename: base,
      badge: "EMPLOYEE REGISTER",
      title: "Staff & Employee Register",
      subtitle: `Generated ${stamp} · ${employees.length} total (${activeStaffCount} active, ${linkedStaffCount} linked to platform access)`,
      documentNo: `EMP-${stamp}`,
      brand,
      tables: [
        {
          caption: "Employee Master Schedule",
          headers: ["Code", "Full Name", "Department", "Job Title", "Role", "Status", "Start Date", "Ccy", "Est. Gross", "Est. Net", "Payout"],
          rows: employees.map((e) => {
            const p = previewEmployeeCompensation(e);
            return [
              e.employee_code, e.full_name, e.department, e.job_title, roleLabel(e.assigned_role),
              e.status, e.start_date, e.pay_currency, p.gross, p.net,
              `${e.payment_method} ${e.bank_account_number || e.mobile_money_number || ""}`.trim(),
            ];
          }),
          numericColumns: [8, 9],
        },
      ],
    };

    if (fmt === "csv") downloadCsv(base, headers, rows);
    else if (fmt === "tsv") downloadTsv(base, headers, rows);
    else if (fmt === "json") downloadJson(base, { exportedAt: stamp, count: employees.length, employees });
    else if (fmt === "xml") downloadXml(base, "employee_register", employees, { exported_at: stamp });
    else if (fmt === "html") downloadHtmlDocument(doc);
    else if (fmt === "pdf") openPrintableDocument(doc);
    else if (fmt === "xlsx") {
      downloadXlsx(base, [
        {
          name: "Employee Register",
          title: `${brand.name} — Employee Register`,
          subtitle: `As at ${stamp} · ${employees.length} records`,
          headers,
          rows,
        },
      ]);
    }
  }

  function downloadEmployeeTemplate() {
    downloadCsv(
      "asp-employee-import-template",
      [
        "employee_code", "full_name", "email", "phone", "department", "job_title",
        "employment_type", "assigned_role", "start_date", "status", "national_id_number",
        "tax_id_number", "nssa_number", "pay_currency", "base_salary", "housing_allowance",
        "transport_allowance", "other_allowance", "paye_rate", "apply_aids_levy",
        "nssa_employee_rate", "nssa_employer_rate", "nssa_ceiling", "medical_aid_employee",
        "payment_method", "bank_name", "bank_account_number", "mobile_money_number", "notes",
      ],
      [
        [
          "", "Tariro Moyo", "tariro.moyo@example.com", "0771234567", "Academic & Tutoring", "Lead Academic Tutor",
          "full_time", "tutor", stamp, "active", "63-123456A42",
          "2001234567", "1234567K", "USD", 650, 100,
          50, 0, 20, "true",
          4.5, 4.5, 700, 25,
          "bank_transfer", "POSB", "100123456789", "0771234567", "Sample row — replace before importing",
        ],
      ],
    );
  }

  function downloadPayrollItemTemplate() {
    downloadCsv(
      "asp-payroll-lines-import-template",
      [
        "employee_code", "full_name", "email", "department", "job_title", "days_worked",
        "basic_salary", "housing_allowance", "transport_allowance", "other_allowance",
        "overtime_hours", "overtime_pay", "bonus", "commission", "reimbursements",
        "paye_tax", "aids_levy", "nssa_employee", "medical_aid_employee", "pension_employee",
        "loan_deduction", "unpaid_leave_deduction", "other_deduction",
        "nssa_employer", "medical_aid_employer", "pension_employer", "notes",
      ],
      [
        [
          employees[0]?.employee_code || "ASP-EMP-2026-0001",
          employees[0]?.full_name || "Tariro Moyo",
          employees[0]?.email || "tariro.moyo@example.com",
          employees[0]?.department || "Academic & Tutoring",
          employees[0]?.job_title || "Lead Academic Tutor",
          22, 650, 100, 50, 0, 0, 0, 50, 0, 0, 120, 3.6, 29.25, 25, 0, 0, 0, 0, 29.25, 0, 0, "Sample row",
        ],
      ],
    );
  }

  const parsedEmpImport = useMemo(() => {
    if (!empImportText.trim()) return [];
    const { objects } = mapCsvToObjects(empImportText, EMPLOYEE_CSV_ALIASES);
    return objects.map((o) => {
      const cleaned: Row = { ...o };
      for (const k of [
        "base_salary", "housing_allowance", "transport_allowance", "other_allowance",
        "default_bonus", "overtime_hourly_rate", "paye_rate", "paye_fixed", "aids_levy_rate",
        "nssa_employee_rate", "nssa_employer_rate", "nssa_ceiling", "medical_aid_employee",
        "medical_aid_employer", "pension_employee_rate", "pension_employer_rate",
        "loan_deduction", "other_deduction",
      ]) {
        if (k in cleaned) cleaned[k] = cleanNumericInput(cleaned[k]);
      }
      if ("tax_exempt" in cleaned) cleaned.tax_exempt = cleanBooleanInput(cleaned.tax_exempt, false);
      if ("apply_aids_levy" in cleaned) cleaned.apply_aids_levy = cleanBooleanInput(cleaned.apply_aids_levy, true);
      return cleaned;
    });
  }, [empImportText]);

  const parsedItemImport = useMemo(() => {
    if (!itemImportText.trim()) return [];
    const { objects } = mapCsvToObjects(itemImportText, PAYROLL_ITEM_CSV_ALIASES);
    return objects.map((o) => {
      const cleaned: Row = { ...o };
      for (const k of [
        "standard_days", "days_worked", "basic_salary", "housing_allowance", "transport_allowance",
        "other_allowance", "overtime_hours", "overtime_pay", "bonus", "commission", "reimbursements",
        "paye_tax", "aids_levy", "nssa_employee", "medical_aid_employee", "pension_employee",
        "loan_deduction", "unpaid_leave_deduction", "other_deduction",
        "nssa_employer", "medical_aid_employer", "pension_employer",
      ]) {
        if (k in cleaned) cleaned[k] = cleanNumericInput(cleaned[k]);
      }
      return cleaned;
    });
  }, [itemImportText]);

  async function handleFilePick(file: File | null, target: "employees" | "items") {
    if (!file) return;
    const text = await file.text();
    if (target === "employees") setEmpImportText(text);
    else setItemImportText(text);
  }

  async function saveEmployeeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editEmp) return;
    const res = await runRpc(
      "workspace_save_employee",
      { p_values: editEmp },
      editEmp.id ? `Updated employee ${editEmp.full_name}.` : `Added ${editEmp.full_name} to the Employee Register.`,
    );
    if (res.ok) setEditEmp(null);
  }

  async function createRunSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await runRpc(
      "generate_monthly_payroll_run",
      {
        p_input: {
          period_month: nrMonth,
          currency: nrCurrency,
          pay_date: nrPayDate,
          title: nrTitle || undefined,
          exchange_rate: nrCurrency === repCur ? 1 : nrFxRate,
          fx_rate_quote: nrFxQuote,
          fx_rate_source: nrCurrency === repCur ? undefined : nrFxSource,
          include_employees: nrIncludeStaff,
          notes: nrNotes || undefined,
        },
      },
      `Created monthly payroll run for ${nrMonth} (${nrCurrency}).`,
    );
    if (res.ok && res.data?.id) {
      setSelectedRunId(res.data.id);
      setImportTargetRunId(res.data.id);
      setNewRunOpen(false);
      setTab("runs");
    }
  }

  async function saveItemSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editItem) return;
    const res = await runRpc("save_payroll_item", { p_values: editItem }, `Saved payslip for ${editItem.full_name}.`);
    if (res.ok) setEditItem(null);
  }

  async function linkAccessSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!linkEmp) return;
    const res = await runRpc(
      "workspace_link_employee_access",
      {
        p_employee_id: linkEmp.id,
        p_profile_id: linkProfileId || null,
        p_sync_role: linkProfileId ? linkRole : null,
        p_suspend: linkProfileId ? linkSuspend : null,
      },
      linkProfileId
        ? `Linked ${linkEmp.full_name} to platform access (${roleLabel(linkRole)}). In-app payslip notice sent.`
        : `Unlinked platform account from ${linkEmp.full_name}.`,
    );
    if (res.ok) setLinkEmp(null);
  }

  const accrualJournal = selectedRun?.accrual_journal_id ? journalMap.get(selectedRun.accrual_journal_id) : null;
  const paymentJournal = selectedRun?.payment_journal_id ? journalMap.get(selectedRun.payment_journal_id) : null;
  const empCompPreview = editEmp ? previewEmployeeCompensation(editEmp) : null;

  const itemPreview = useMemo(() => {
    if (!editItem) return null;
    const n = (k: string) => Math.max(0, Number(editItem[k] || 0) || 0);
    const gross = roundHalfUp(
      n("basic_salary") + n("housing_allowance") + n("transport_allowance") + n("other_allowance") +
      n("overtime_pay") + n("bonus") + n("commission") + n("reimbursements"), 2,
    );
    const ded = roundHalfUp(
      n("paye_tax") + n("aids_levy") + n("nssa_employee") + n("medical_aid_employee") +
      n("pension_employee") + n("loan_deduction") + n("unpaid_leave_deduction") + n("other_deduction"), 2,
    );
    const er = roundHalfUp(n("nssa_employer") + n("medical_aid_employer") + n("pension_employer"), 2);
    return { gross, ded, net: roundHalfUp(gross - ded, 2), er, ctc: roundHalfUp(gross + er, 2) };
  }, [editItem]);

  return (
    <>
      <div className="page-heading">
        <ModuleHeading
          section="PAYROLL & HUMAN RESOURCES (IAS 19)"
          title="Monthly Payroll & Employee Register."
          description="Maintain complete employee profiles, link staff to platform RBAC roles, run monthly multi-currency payrolls, notify staff of payslips, post balanced double-entry journals straight to the General Ledger, and import or export in every format."
        />
        <div className="heading-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="exec-button ghost" onClick={() => { setEditEmp(emptyEmployee(repCur)); }}>
            <Plus size={14} /> Add Employee
          </button>
          <button type="button" className="exec-button primary" onClick={() => setNewRunOpen(true)}>
            <Calendar size={14} /> New Monthly Payroll
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="stat-grid" style={{ marginBottom: 16 }}>
        {[
          { label: "Active Employees", value: String(activeStaffCount), note: `${employees.length} total in register` },
          { label: "Platform Access Linked", value: `${linkedStaffCount} / ${employees.length}`, note: "Synced to /admin/users & /manage/payslips" },
          { label: `Est. Monthly Gross (${repCur})`, value: `${repCur} ${fmtMoney(estMonthlyGross)}`, note: "Active staff in reporting currency" },
          { label: "Posted / Paid Payroll", value: `${repCur} ${fmtMoney(ytdNetPaid)}`, note: `${runs.length} payroll run(s) recorded` },
        ].map((k) => (
          <div className="stat-card" key={k.label}>
            <div className="stat-top"><span>{k.label}</span></div>
            <div className="stat-value" style={{ fontSize: 22, marginTop: 10 }}>{k.value}</div>
            <div className="stat-bottom">{k.note}</div>
          </div>
        ))}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-body" style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <button type="button" className={`table-tab ${tab === "runs" ? "selected" : ""}`} onClick={() => setTab("runs")}>
              Monthly Payroll Runs ({runs.length})
            </button>
            <button type="button" className={`table-tab ${tab === "employees" ? "selected" : ""}`} onClick={() => setTab("employees")}>
              Employee Register &amp; Access ({employees.length})
            </button>
            <button type="button" className={`table-tab ${tab === "io" ? "selected" : ""}`} onClick={() => setTab("io")}>
              Import / Export Centre
            </button>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/admin/users" className="exec-button ghost" style={{ fontSize: 11 }}>
              <KeyRound size={12} /> Role Matrix
            </Link>
            <Link href="/finance/accounting" className="exec-button ghost" style={{ fontSize: 11 }}>
              <BookOpenCheck size={12} /> GL Journals
            </Link>
            <Link href="/finance/cash-flow" className="exec-button ghost" style={{ fontSize: 11 }}>
              Cash Flow <ArrowUpRight size={12} />
            </Link>
          </div>
        </div>
      </div>

      {error && <p className="error-note" role="alert">{error}</p>}
      {errMsg && <p className="error-note" role="alert">{errMsg}</p>}
      {statusMsg && <p className="governance-success" role="status">{statusMsg}</p>}

      {/* ===================== TAB 1: MONTHLY PAYROLL RUNS ===================== */}
      {tab === "runs" && (
        <div style={{ display: "grid", gap: 18 }}>
          {/* Runs Directory Table */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Payroll Runs History</h2>
                <p>Select a monthly run to manage payslips, approve, post double-entry journals, or download in any format</p>
              </div>
              <button type="button" className="exec-button primary" onClick={() => setNewRunOpen(true)}>
                <Plus size={13} /> Run Monthly Payroll
              </button>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr>
                    <th>RUN CODE</th><th>PERIOD</th><th>TITLE</th><th>PAY DATE</th><th>STAFF</th>
                    <th>GROSS</th><th>DEDUCTIONS</th><th>NET PAY</th><th>COST TO CO.</th>
                    <th>STATUS</th><th>GL JOURNALS</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => {
                    const accJ = r.accrual_journal_id ? journalMap.get(r.accrual_journal_id) : null;
                    const payJ = r.payment_journal_id ? journalMap.get(r.payment_journal_id) : null;
                    const isSel = selectedRun?.id === r.id;
                    return (
                      <tr
                        key={r.id}
                        onClick={() => setSelectedRunId(r.id)}
                        style={{ cursor: "pointer", background: isSel ? "#182834" : undefined }}
                      >
                        <td className="table-id">{r.run_code}</td>
                        <td><strong>{r.period_month}</strong></td>
                        <td>{r.title}</td>
                        <td>{r.pay_date}</td>
                        <td>{r.employee_count}</td>
                        <td>{r.currency} {fmtMoney(Number(r.total_gross || 0))}</td>
                        <td>{r.currency} {fmtMoney(Number(r.total_deductions || 0))}</td>
                        <td><strong>{r.currency} {fmtMoney(Number(r.total_net || 0))}</strong></td>
                        <td>{r.currency} {fmtMoney(Number(r.total_cost_to_company || 0))}</td>
                        <td><span className={statusBadge(r.status)}>{r.status}</span></td>
                        <td style={{ fontSize: 11 }}>
                          {accJ ? <div>Accrual: <span className="badge neutral">{accJ.status}</span></div> : <span style={{ color: "#8b98a9" }}>Accrual: —</span>}
                          {payJ && <div>Payout: <span className="badge blue">{payJ.status}</span></div>}
                        </td>
                      </tr>
                    );
                  })}
                  {!runs.length && (
                    <tr>
                      <td colSpan={11}>
                        <div className="empty-state">
                          <h3>No monthly payroll runs yet</h3>
                          <p>Add your staff under <strong>Employee Register &amp; Access</strong> (or import via CSV), then click <strong>New Monthly Payroll</strong> to auto-calculate salaries, PAYE, AIDS Levy, NSSA, and payslips.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Active Selected Run Workspace */}
          {selectedRun && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>
                    {selectedRun.title}{" "}
                    <span className={statusBadge(selectedRun.status)} style={{ marginLeft: 8 }}>{selectedRun.status}</span>
                  </h2>
                  <p>
                    {selectedRun.run_code} · Period {selectedRun.period_start} to {selectedRun.period_end} · Pay Date {selectedRun.pay_date} ·{" "}
                    <strong>{runItems.length} employee(s)</strong> · Net Payable:{" "}
                    <strong>{selectedRun.currency} {fmtMoney(Number(selectedRun.total_net || 0))}</strong>
                    {selectedRun.currency !== selectedRun.reporting_currency && (
                      <> · FX: {selectedRun.exchange_rate} ({selectedRun.reporting_currency} {fmtMoney(Number(selectedRun.reporting_total_net || 0))})</>
                    )}
                  </p>
                </div>

                {/* Workflow Action Buttons */}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {["draft", "reviewed"].includes(selectedRun.status) && (
                    <button
                      type="button"
                      className="exec-button ghost"
                      onClick={() =>
                        setEditItem({
                          id: "",
                          payroll_run_id: selectedRun.id,
                          employee_id: "",
                          employee_code: "",
                          full_name: "",
                          email: "",
                          department: "Operations",
                          job_title: "",
                          standard_days: 22,
                          days_worked: 22,
                          basic_salary: 0,
                          housing_allowance: 0,
                          transport_allowance: 0,
                          other_allowance: 0,
                          overtime_hours: 0,
                          overtime_pay: 0,
                          bonus: 0,
                          commission: 0,
                          reimbursements: 0,
                          paye_tax: 0,
                          aids_levy: 0,
                          nssa_employee: 0,
                          medical_aid_employee: 0,
                          pension_employee: 0,
                          loan_deduction: 0,
                          unpaid_leave_deduction: 0,
                          other_deduction: 0,
                          nssa_employer: 0,
                          medical_aid_employer: 0,
                          pension_employer: 0,
                          notes: "",
                        })
                      }
                    >
                      <Plus size={12} /> Add Payslip Line
                    </button>
                  )}
                  {selectedRun.status === "draft" && (
                    <button
                      type="button"
                      className="exec-button ghost"
                      disabled={busy || runItems.length === 0}
                      onClick={() => void runRpc("transition_payroll_run", { p_run_id: selectedRun.id, p_action: "submit_review" }, "Payroll run submitted for owner review.")}
                    >
                      <Send size={12} /> Submit for Review
                    </button>
                  )}
                  {isOwner && ["draft", "reviewed"].includes(selectedRun.status) && (
                    <button
                      type="button"
                      className="exec-button primary"
                      disabled={busy || runItems.length === 0}
                      onClick={() => void runRpc("transition_payroll_run", { p_run_id: selectedRun.id, p_action: "approve" }, "Payroll run approved! Linked staff notified of ready payslips.")}
                    >
                      <CheckCircle2 size={12} /> Approve Payroll
                    </button>
                  )}
                  {["reviewed", "approved"].includes(selectedRun.status) && canReadAccounting && (!accrualJournal || accrualJournal.status === "cancelled") && (
                    <button type="button" className="exec-button primary" disabled={busy} onClick={autoPickGlAccounts}>
                      <BookOpenCheck size={12} /> Draft GL Accrual Journal
                    </button>
                  )}
                  {["approved", "posted"].includes(selectedRun.status) && canReadAccounting && (!paymentJournal || paymentJournal.status === "cancelled") && (
                    <button
                      type="button"
                      className="exec-button ghost"
                      disabled={busy}
                      onClick={() => {
                        setPayCashAcct(selectedRun.payment_cash_account_id || cashAccounts[0]?.id || "");
                        setPayDate(selectedRun.pay_date || stamp);
                        setPayRef(`${selectedRun.run_code}-PAYOUT`);
                        setPayModalOpen(true);
                      }}
                    >
                      <Wallet size={12} /> Draft Payout Journal
                    </button>
                  )}
                  {isOwner && ["approved", "posted"].includes(selectedRun.status) && (
                    <button
                      type="button"
                      className="exec-button ghost"
                      disabled={busy}
                      onClick={() => void runRpc("transition_payroll_run", { p_run_id: selectedRun.id, p_action: "mark_paid_manual", p_note: `${selectedRun.run_code}-MANUAL` }, "Marked payroll run and pending payslips as paid.")}
                    >
                      <ShieldCheck size={12} /> Mark Paid
                    </button>
                  )}
                  {["reviewed", "approved"].includes(selectedRun.status) && (
                    <button
                      type="button"
                      className="exec-button ghost"
                      disabled={busy}
                      onClick={() => void runRpc("transition_payroll_run", { p_run_id: selectedRun.id, p_action: "return_draft" }, "Returned payroll run to draft.")}
                    >
                      <RotateCcw size={12} /> Return Draft
                    </button>
                  )}
                  {isOwner && selectedRun.status !== "voided" && (
                    <button
                      type="button"
                      className="exec-button ghost"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Void payroll run ${selectedRun.run_code}?`)) {
                          void runRpc("transition_payroll_run", { p_run_id: selectedRun.id, p_action: "void", p_note: "Voided by owner" }, "Payroll run voided.");
                        }
                      }}
                    >
                      <Ban size={12} /> Void
                    </button>
                  )}
                </div>
              </div>

              {/* Linked GL Journal Status Strip */}
              {(accrualJournal || paymentJournal) && (
                <div className="panel-body" style={{ display: "flex", gap: 14, flexWrap: "wrap", borderBottom: "1px solid #1e2d3b", background: "#0e1b26", fontSize: 12 }}>
                  {accrualJournal && (
                    <span>
                      <strong>Accrual Journal:</strong> <code>{accrualJournal.journal_no}</code>{" "}
                      <span className={statusBadge(accrualJournal.status)}>{accrualJournal.status}</span>
                    </span>
                  )}
                  {paymentJournal && (
                    <span>
                      <strong>Disbursement Journal:</strong> <code>{paymentJournal.journal_no}</code>{" "}
                      <span className={statusBadge(paymentJournal.status)}>{paymentJournal.status}</span>
                    </span>
                  )}
                  <Link href="/finance/accounting" style={{ color: "#9dd8c6", textDecoration: "underline", marginLeft: "auto" }}>
                    Approve &amp; Execute Journals in Accounting Controls →
                  </Link>
                </div>
              )}

              {/* Multi-Format Download Strip (ALL FORMATS!) */}
              <div className="panel-body" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", borderBottom: "1px solid #1e2d3b" }}>
                <span style={{ fontSize: 11, color: "#94a3b8", marginRight: 6, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Download run:
                </span>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "pdf")}><Printer size={12} /> PDF Register</button>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "batch_pdf")}><FileText size={12} /> All Payslips PDF</button>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "xlsx")}><FileSpreadsheet size={12} /> Excel (.xlsx · 4 sheets)</button>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "csv")}><Download size={12} /> CSV</button>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "bank_csv")}><Download size={12} /> Bank Payout CSV</button>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "statutory_csv")}><Download size={12} /> ZIMRA/NSSA CSV</button>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "tsv")}><Download size={12} /> TSV</button>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "json")}><FileCode2 size={12} /> JSON</button>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "xml")}><FileCode2 size={12} /> XML</button>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "html")}><Download size={12} /> HTML</button>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "email")}><Mail size={12} /> Email</button>
                <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportPayrollRun(selectedRun, runItems, "whatsapp")}><MessageCircle size={12} /> WhatsApp</button>
              </div>

              {/* Statutory Summary Mini Strip */}
              <div className="panel-body" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, borderBottom: "1px solid #1e2d3b", fontSize: 12 }}>
                <div><span style={{ color: "#8b98a9", display: "block", fontSize: 11 }}>Basic Salaries</span><strong>{selectedRun.currency} {fmtMoney(Number(selectedRun.total_basic || 0))}</strong></div>
                <div><span style={{ color: "#8b98a9", display: "block", fontSize: 11 }}>Allowances &amp; OT/Bonus</span><strong>{selectedRun.currency} {fmtMoney(Number(selectedRun.total_allowances || 0) + Number(selectedRun.total_overtime_bonus || 0))}</strong></div>
                <div><span style={{ color: "#8b98a9", display: "block", fontSize: 11 }}>Total Gross Pay</span><strong>{selectedRun.currency} {fmtMoney(Number(selectedRun.total_gross || 0))}</strong></div>
                <div><span style={{ color: "#8b98a9", display: "block", fontSize: 11 }}>PAYE + AIDS Levy</span><strong>{selectedRun.currency} {fmtMoney(Number(selectedRun.total_paye || 0) + Number(selectedRun.total_aids_levy || 0))}</strong></div>
                <div><span style={{ color: "#8b98a9", display: "block", fontSize: 11 }}>NSSA (EE + ER)</span><strong>{selectedRun.currency} {fmtMoney(Number(selectedRun.total_nssa_employee || 0) + Number(selectedRun.total_nssa_employer || 0))}</strong></div>
                <div><span style={{ color: "#8b98a9", display: "block", fontSize: 11 }}>Total Net Pay</span><strong style={{ color: "#9dd8c6" }}>{selectedRun.currency} {fmtMoney(Number(selectedRun.total_net || 0))}</strong></div>
                <div><span style={{ color: "#8b98a9", display: "block", fontSize: 11 }}>Employer Contrib.</span><strong>{selectedRun.currency} {fmtMoney(Number(selectedRun.total_employer_cost || 0))}</strong></div>
                <div><span style={{ color: "#8b98a9", display: "block", fontSize: 11 }}>Cost to Company</span><strong>{selectedRun.currency} {fmtMoney(Number(selectedRun.total_cost_to_company || 0))}</strong></div>
              </div>

              {/* Payslip Lines Table */}
              <div className="table-overflow">
                <table className="exec-table">
                  <thead>
                    <tr>
                      <th>PAYSLIP</th><th>EMPLOYEE</th><th>DAYS</th><th>BASIC</th><th>ALLOW / OT</th>
                      <th>GROSS</th><th>PAYE + AIDS</th><th>NSSA EE</th><th>OTHER DED</th>
                      <th>NET PAY</th><th>EMPLOYER</th><th>CTC</th><th>STATUS</th><th>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runItems.map((i) => {
                      const allowOt =
                        Number(i.housing_allowance || 0) + Number(i.transport_allowance || 0) +
                        Number(i.other_allowance || 0) + Number(i.overtime_pay || 0) +
                        Number(i.bonus || 0) + Number(i.commission || 0) + Number(i.reimbursements || 0);
                      const othDed =
                        Number(i.medical_aid_employee || 0) + Number(i.pension_employee || 0) +
                        Number(i.loan_deduction || 0) + Number(i.unpaid_leave_deduction || 0) + Number(i.other_deduction || 0);
                      return (
                        <tr key={i.id}>
                          <td className="table-id">{i.payslip_no}</td>
                          <td>
                            <strong>{i.full_name}</strong>
                            <small style={{ display: "block", color: "#8b98a9" }}>{i.employee_code} · {i.job_title || i.department}</small>
                          </td>
                          <td>{i.days_worked}/{i.standard_days}</td>
                          <td>{fmtMoney(Number(i.basic_salary || 0))}</td>
                          <td>{fmtMoney(allowOt)}</td>
                          <td><strong>{fmtMoney(Number(i.gross_pay || 0))}</strong></td>
                          <td>{fmtMoney(Number(i.paye_tax || 0) + Number(i.aids_levy || 0))}</td>
                          <td>{fmtMoney(Number(i.nssa_employee || 0))}</td>
                          <td>{fmtMoney(othDed)}</td>
                          <td><strong style={{ color: "#9dd8c6" }}>{fmtMoney(Number(i.net_pay || 0))}</strong></td>
                          <td>{fmtMoney(Number(i.total_employer_contrib || 0))}</td>
                          <td>{fmtMoney(Number(i.cost_to_company || 0))}</td>
                          <td><span className={statusBadge(i.payment_status)}>{i.payment_status}</span></td>
                          <td>
                            <div style={{ display: "flex", gap: 4 }}>
                              <button
                                type="button"
                                className="exec-button ghost"
                                style={{ padding: "4px 7px", fontSize: 10 }}
                                title="Print / Save Payslip PDF"
                                onClick={() => openPrintableDocument(buildPayslipDoc(selectedRun, i))}
                              >
                                <Printer size={11} /> PDF
                              </button>
                              <button
                                type="button"
                                className="exec-button ghost"
                                style={{ padding: "4px 7px", fontSize: 10 }}
                                title="Email payslip summary"
                                onClick={() => {
                                  const txt = buildShareText({
                                    brand,
                                    docLabel: "Employee Payslip",
                                    documentNo: i.payslip_no,
                                    lines: [
                                      ["Employee", `${i.full_name} (${i.employee_code})`],
                                      ["Period", `${selectedRun.period_month} · Pay Date ${selectedRun.pay_date}`],
                                      ["Gross Pay", `${selectedRun.currency} ${fmtMoney(Number(i.gross_pay || 0))}`],
                                      ["Total Deductions", `${selectedRun.currency} ${fmtMoney(Number(i.total_deductions || 0))}`],
                                      ["Net Take-Home Pay", `${selectedRun.currency} ${fmtMoney(Number(i.net_pay || 0))}`],
                                    ],
                                    footerNote: "Sign in to your ASP Employee Workspace (/manage/payslips) to download the full branded PDF payslip.",
                                  });
                                  shareViaEmail(`${brand.name} — Payslip ${selectedRun.period_month} (${i.payslip_no})`, txt, i.email || "");
                                }}
                              >
                                <Mail size={11} />
                              </button>
                              {["draft", "reviewed"].includes(selectedRun.status) && (
                                <>
                                  <button
                                    type="button"
                                    className="exec-button ghost"
                                    style={{ padding: "4px 7px", fontSize: 10 }}
                                    onClick={() => setEditItem({ ...i })}
                                  >
                                    <Edit3 size={11} />
                                  </button>
                                  <button
                                    type="button"
                                    className="exec-button ghost"
                                    style={{ padding: "4px 7px", fontSize: 10 }}
                                    disabled={busy}
                                    onClick={() => {
                                      if (window.confirm(`Remove ${i.full_name} from ${selectedRun.run_code}?`)) {
                                        void runRpc("delete_payroll_item", { p_item_id: i.id }, `Removed ${i.full_name} from run.`);
                                      }
                                    }}
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {!runItems.length && (
                      <tr>
                        <td colSpan={14}>
                          <div className="empty-state">
                            <h3>No payslip lines in this run yet</h3>
                            <p>Click <strong>Add Payslip Line</strong> above or import a CSV batch under <strong>Import / Export Centre</strong>.</p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* ===================== TAB 2: EMPLOYEE REGISTER & ACCESS ===================== */}
      {tab === "employees" && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Employee Register ({filteredEmployees.length} of {employees.length})</h2>
              <p>Complete personal, statutory (TIN / NSSA / National ID), emergency contact, bank/wallet, compensation, and platform role-access details</p>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" className="exec-button ghost" style={{ fontSize: 11 }} onClick={() => exportEmployees("pdf")}><Printer size={12} /> PDF</button>
              <button type="button" className="exec-button ghost" style={{ fontSize: 11 }} onClick={() => exportEmployees("xlsx")}><FileSpreadsheet size={12} /> .xlsx</button>
              <button type="button" className="exec-button ghost" style={{ fontSize: 11 }} onClick={() => exportEmployees("csv")}><Download size={12} /> CSV</button>
              <button type="button" className="exec-button ghost" style={{ fontSize: 11 }} onClick={() => exportEmployees("json")}><FileCode2 size={12} /> JSON</button>
              <button type="button" className="exec-button primary" onClick={() => setEditEmp(emptyEmployee(repCur))}>
                <Plus size={13} /> Add Employee
              </button>
            </div>
          </div>

          <div className="panel-body" style={{ display: "flex", gap: 8, flexWrap: "wrap", borderBottom: "1px solid #1e2d3b" }}>
            <input
              type="search"
              className="workspace-input"
              placeholder="Search code, name, email, role, ID..."
              style={{ minWidth: 220, flex: 1 }}
              value={empSearch}
              onChange={(e) => setEmpSearch(e.target.value)}
            />
            <select className="workspace-input" style={{ width: 170 }} value={empDeptFilter} onChange={(e) => setEmpDeptFilter(e.target.value)}>
              <option value="all">All departments</option>
              {[...new Set([...DEPARTMENTS, ...employees.map((e) => e.department).filter(Boolean)])].map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <select className="workspace-input" style={{ width: 150 }} value={empStatusFilter} onChange={(e) => setEmpStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="on_leave">On Leave</option>
              <option value="suspended">Suspended</option>
              <option value="terminated">Terminated</option>
            </select>
          </div>

          <div className="table-overflow">
            <table className="exec-table">
              <thead>
                <tr>
                  <th>CODE</th><th>EMPLOYEE</th><th>DEPT &amp; TITLE</th><th>PLATFORM ACCESS</th>
                  <th>STATUTORY IDS</th><th>COMPENSATION</th><th>PAYOUT</th><th>STATUS</th><th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((e) => {
                  const comp = previewEmployeeCompensation(e);
                  const linkedProf = e.profile_id ? profileMap.get(e.profile_id) : null;
                  return (
                    <tr key={e.id}>
                      <td className="table-id">{e.employee_code}</td>
                      <td>
                        <strong>{e.full_name}</strong>
                        <small style={{ display: "block", color: "#8b98a9" }}>{e.email}{e.phone ? ` · ${e.phone}` : ""}</small>
                      </td>
                      <td>
                        <strong>{e.job_title}</strong>
                        <small style={{ display: "block", color: "#8b98a9" }}>{e.department} · {String(e.employment_type).replace(/_/g, " ")}</small>
                      </td>
                      <td>
                        <span className={`badge ${e.profile_id ? "" : "neutral"}`}>
                          {roleLabel(e.assigned_role)}
                        </span>
                        <small style={{ display: "block", color: e.profile_id ? "#9dd8c6" : "#8b98a9", marginTop: 2 }}>
                          {e.profile_id ? `✓ Linked (${linkedProf?.email || "active"})` : "Not linked to user login"}
                        </small>
                      </td>
                      <td style={{ fontSize: 11 }}>
                        <div>ID: {e.national_id_number || "—"}</div>
                        <div style={{ color: "#8b98a9" }}>TIN: {e.tax_id_number || "—"} · NSSA: {e.nssa_number || "—"}</div>
                      </td>
                      <td>
                        <strong>{e.pay_currency} {fmtMoney(comp.gross)}</strong> <small style={{ color: "#8b98a9" }}>gross</small>
                        <small style={{ display: "block", color: "#9dd8c6" }}>Net ≈ {e.pay_currency} {fmtMoney(comp.net)}</small>
                      </td>
                      <td style={{ fontSize: 11 }}>
                        <div>{String(e.payment_method || "bank_transfer").replace(/_/g, " ")}</div>
                        <div style={{ color: "#8b98a9" }}>{e.bank_name ? `${e.bank_name} · ` : ""}{e.bank_account_number || e.mobile_money_number || "—"}</div>
                      </td>
                      <td><span className={statusBadge(e.status)}>{String(e.status).replace(/_/g, " ")}</span></td>
                      <td>
                        <div style={{ display: "flex", gap: 4 }}>
                          <button type="button" className="exec-button ghost" style={{ padding: "4px 8px", fontSize: 10 }} onClick={() => setEditEmp({ ...e })}>
                            <Edit3 size={11} /> Edit
                          </button>
                          {isOwner && (
                            <button
                              type="button"
                              className="exec-button ghost"
                              style={{ padding: "4px 8px", fontSize: 10 }}
                              title="Link to user login & sync platform role"
                              onClick={() => {
                                setLinkEmp(e);
                                setLinkProfileId(e.profile_id || "");
                                setLinkRole((e.assigned_role || "employee") as Role);
                                setLinkSuspend(Boolean(linkedProf?.is_suspended));
                              }}
                            >
                              <Link2 size={11} /> Access
                            </button>
                          )}
                          {isOwner && (
                            <button
                              type="button"
                              className="exec-button ghost"
                              style={{ padding: "4px 7px", fontSize: 10 }}
                              disabled={busy}
                              onClick={() => {
                                if (window.confirm(`Delete employee ${e.full_name} (${e.employee_code})? Only possible if they have no payroll history.`)) {
                                  void runRpc("workspace_delete_employee", { p_employee_id: e.id }, `Deleted ${e.full_name}.`);
                                }
                              }}
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!filteredEmployees.length && (
                  <tr>
                    <td colSpan={9}>
                      <div className="empty-state">
                        <Users size={22} style={{ margin: "0 auto 8px", opacity: 0.7 }} />
                        <h3>No employees found</h3>
                        <p>Click <strong>Add Employee</strong> to enter a staff profile, or bulk-import your team from CSV under <strong>Import / Export Centre</strong>.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ===================== TAB 3: IMPORT / EXPORT CENTRE ===================== */}
      {tab === "io" && (
        <div style={{ display: "grid", gap: 18 }}>
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>1. Import Employees (CSV / TSV)</h2>
                <p>Matches existing staff by <code>employee_code</code> or <code>email</code> (updates matches, inserts new staff with automatic <code>ASP-EMP-YYYY-NNNN</code> IDs)</p>
              </div>
              <button type="button" className="exec-button ghost" onClick={downloadEmployeeTemplate}>
                <Download size={12} /> Download CSV Template
              </button>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 12 }}>
              <input
                type="file"
                accept=".csv,.tsv,.txt,text/csv"
                className="workspace-input"
                onChange={(e) => void handleFilePick(e.target.files?.[0] || null, "employees")}
              />
              <textarea
                className="workspace-input"
                rows={5}
                placeholder="Or paste CSV / Excel tab-separated rows here (including header row)..."
                value={empImportText}
                onChange={(e) => setEmpImportText(e.target.value)}
              />
              {parsedEmpImport.length > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                  <span className="badge blue">Parsed {parsedEmpImport.length} row(s) ready to import</span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="button" className="exec-button ghost" onClick={() => setEmpImportText("")}>Clear</button>
                    <button
                      type="button"
                      className="exec-button primary"
                      disabled={busy}
                      onClick={async () => {
                        const res = await runRpc("workspace_import_employees", { p_rows: parsedEmpImport }, "Employee import completed.");
                        if (res.ok && res.data) {
                          setStatusMsg(`Imported employees: ${res.data.inserted} inserted, ${res.data.updated} updated, ${res.data.skipped} skipped.`);
                          setEmpImportText("");
                        }
                      }}
                    >
                      {busy ? <Loader2 size={13} /> : <Upload size={13} />} Import {parsedEmpImport.length} Employee(s)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>2. Import Monthly Payroll Lines (CSV / TSV)</h2>
                <p>Bulk-upload monthly hours, overtime, bonuses, commissions, or statutory adjustments directly into a Draft / In-Review payroll run</p>
              </div>
              <button type="button" className="exec-button ghost" onClick={downloadPayrollItemTemplate}>
                <Download size={12} /> Download Payroll CSV Template
              </button>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 12 }}>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <label style={{ fontSize: 12 }}>Target Draft Run:</label>
                <select
                  className="workspace-input"
                  style={{ minWidth: 260 }}
                  value={importTargetRunId}
                  onChange={(e) => setImportTargetRunId(e.target.value)}
                >
                  <option value="">-- Select a Draft / In-Review Run --</option>
                  {runs.filter((r) => ["draft", "reviewed"].includes(r.status)).map((r) => (
                    <option key={r.id} value={r.id}>{r.run_code} — {r.title} ({r.status})</option>
                  ))}
                </select>
              </div>
              <input
                type="file"
                accept=".csv,.tsv,.txt,text/csv"
                className="workspace-input"
                onChange={(e) => void handleFilePick(e.target.files?.[0] || null, "items")}
              />
              <textarea
                className="workspace-input"
                rows={5}
                placeholder="Or paste payroll CSV / TSV lines here..."
                value={itemImportText}
                onChange={(e) => setItemImportText(e.target.value)}
              />
              {parsedItemImport.length > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                  <span className="badge blue">Parsed {parsedItemImport.length} payslip row(s)</span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="button" className="exec-button ghost" onClick={() => setItemImportText("")}>Clear</button>
                    <button
                      type="button"
                      className="exec-button primary"
                      disabled={busy || !importTargetRunId}
                      onClick={async () => {
                        const res = await runRpc(
                          "import_payroll_items",
                          { p_run_id: importTargetRunId, p_rows: parsedItemImport },
                          "Payroll lines imported.",
                        );
                        if (res.ok && res.data) {
                          setStatusMsg(`Imported ${res.data.imported} payslip line(s) (${res.data.skipped} skipped). Totals recomputed automatically.`);
                          setItemImportText("");
                          setSelectedRunId(importTargetRunId);
                        }
                      }}
                    >
                      <Upload size={13} /> Import into Run
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>3. Complete Employee Register Exports (All Formats)</h2>
                <p>Export all {employees.length} employee master records with statutory IDs, bank details, and compensation rates</p>
              </div>
            </div>
            <div className="panel-body" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="exec-button ghost" onClick={() => exportEmployees("pdf")}><Printer size={13} /> Branded PDF</button>
              <button type="button" className="exec-button ghost" onClick={() => exportEmployees("xlsx")}><FileSpreadsheet size={13} /> Excel (.xlsx)</button>
              <button type="button" className="exec-button ghost" onClick={() => exportEmployees("csv")}><Download size={13} /> CSV</button>
              <button type="button" className="exec-button ghost" onClick={() => exportEmployees("tsv")}><Download size={13} /> TSV</button>
              <button type="button" className="exec-button ghost" onClick={() => exportEmployees("json")}><FileCode2 size={13} /> JSON</button>
              <button type="button" className="exec-button ghost" onClick={() => exportEmployees("xml")}><FileCode2 size={13} /> XML</button>
              <button type="button" className="exec-button ghost" onClick={() => exportEmployees("html")}><Download size={13} /> HTML</button>
            </div>
          </section>
        </div>
      )}

      {/* ===================== MODAL: ADD / EDIT EMPLOYEE ===================== */}
      {editEmp && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(5,10,16,0.78)", zIndex: 90, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: "24px 12px" }}>
          <form onSubmit={saveEmployeeSubmit} className="panel" style={{ width: "min(920px, 100%)", margin: "auto", background: "#0d1620", border: "1px solid #26394c" }}>
            <div className="panel-header">
              <div>
                <h2>{editEmp.id ? `Edit Employee — ${editEmp.employee_code}` : "Add New Employee"}</h2>
                <p>Auto-generates sequential <code>ASP-EMP-YYYY-NNNN</code> code on save if left blank</p>
              </div>
              <button type="button" className="exec-button ghost" onClick={() => setEditEmp(null)}><X size={14} /></button>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 18 }}>
              {/* Live Compensation Preview */}
              {empCompPreview && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8, padding: 12, background: "#11202e", borderRadius: 8, border: "1px solid #233b4e", fontSize: 12 }}>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Est. Gross</small><strong>{editEmp.pay_currency} {fmtMoney(empCompPreview.gross)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>PAYE + AIDS</small><strong>{fmtMoney(empCompPreview.paye + empCompPreview.aids)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>NSSA (EE / ER)</small><strong>{fmtMoney(empCompPreview.nssaEe)} / {fmtMoney(empCompPreview.nssaEr)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Total Deductions</small><strong>{fmtMoney(empCompPreview.ded)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Est. Net Pay</small><strong style={{ color: "#9dd8c6" }}>{editEmp.pay_currency} {fmtMoney(empCompPreview.net)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Cost to Company</small><strong>{editEmp.pay_currency} {fmtMoney(empCompPreview.ctc)}</strong></div>
                </div>
              )}

              <div>
                <h3 style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9dd8c6", marginBottom: 8 }}>1. PERSONAL &amp; STATUTORY IDENTITY</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
                  <label style={{ fontSize: 11 }}>Full Name *<input required className="workspace-input" value={editEmp.full_name || ""} onChange={(e) => setEditEmp({ ...editEmp, full_name: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Preferred Name<input className="workspace-input" value={editEmp.preferred_name || ""} onChange={(e) => setEditEmp({ ...editEmp, preferred_name: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Employee Code (auto if blank)<input className="workspace-input" placeholder="ASP-EMP-2026-0001" value={editEmp.employee_code || ""} onChange={(e) => setEditEmp({ ...editEmp, employee_code: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Work Email *<input required type="email" className="workspace-input" value={editEmp.email || ""} onChange={(e) => setEditEmp({ ...editEmp, email: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Phone Number<input className="workspace-input" value={editEmp.phone || ""} onChange={(e) => setEditEmp({ ...editEmp, phone: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>WhatsApp Number<input className="workspace-input" value={editEmp.whatsapp_number || ""} onChange={(e) => setEditEmp({ ...editEmp, whatsapp_number: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Date of Birth<input type="date" className="workspace-input" value={editEmp.date_of_birth || ""} onChange={(e) => setEditEmp({ ...editEmp, date_of_birth: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Gender
                    <select className="workspace-input" value={editEmp.gender || ""} onChange={(e) => setEditEmp({ ...editEmp, gender: e.target.value })}>
                      <option value="">Not specified</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="non_binary">Non-binary</option>
                      <option value="prefer_not_to_say">Prefer not to say</option>
                    </select>
                  </label>
                  <label style={{ fontSize: 11 }}>Nationality<input className="workspace-input" value={editEmp.nationality || ""} onChange={(e) => setEditEmp({ ...editEmp, nationality: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>National ID Number<input className="workspace-input" value={editEmp.national_id_number || ""} onChange={(e) => setEditEmp({ ...editEmp, national_id_number: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Passport Number<input className="workspace-input" value={editEmp.passport_number || ""} onChange={(e) => setEditEmp({ ...editEmp, passport_number: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>ZIMRA TIN / Tax ID<input className="workspace-input" value={editEmp.tax_id_number || ""} onChange={(e) => setEditEmp({ ...editEmp, tax_id_number: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>NSSA / Social Security No.<input className="workspace-input" value={editEmp.nssa_number || ""} onChange={(e) => setEditEmp({ ...editEmp, nssa_number: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>City<input className="workspace-input" value={editEmp.city || ""} onChange={(e) => setEditEmp({ ...editEmp, city: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Country<input className="workspace-input" value={editEmp.country || ""} onChange={(e) => setEditEmp({ ...editEmp, country: e.target.value })} /></label>
                  <label style={{ fontSize: 11, gridColumn: "1 / -1" }}>Residential Address<input className="workspace-input" value={editEmp.residential_address || ""} onChange={(e) => setEditEmp({ ...editEmp, residential_address: e.target.value })} /></label>
                </div>
              </div>

              <div>
                <h3 style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9dd8c6", marginBottom: 8 }}>2. EMERGENCY CONTACT (NEXT OF KIN)</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
                  <label style={{ fontSize: 11 }}>Contact Name<input className="workspace-input" value={editEmp.emergency_contact_name || ""} onChange={(e) => setEditEmp({ ...editEmp, emergency_contact_name: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Relationship<input className="workspace-input" placeholder="Spouse / Parent / Sibling" value={editEmp.emergency_contact_relationship || ""} onChange={(e) => setEditEmp({ ...editEmp, emergency_contact_relationship: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Emergency Phone<input className="workspace-input" value={editEmp.emergency_contact_phone || ""} onChange={(e) => setEditEmp({ ...editEmp, emergency_contact_phone: e.target.value })} /></label>
                </div>
              </div>

              <div>
                <h3 style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9dd8c6", marginBottom: 8 }}>3. EMPLOYMENT &amp; PLATFORM ACCESS ROLE</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
                  <label style={{ fontSize: 11 }}>Department
                    <input list="asp-depts" className="workspace-input" value={editEmp.department || ""} onChange={(e) => setEditEmp({ ...editEmp, department: e.target.value })} />
                    <datalist id="asp-depts">{DEPARTMENTS.map((d) => <option key={d} value={d} />)}</datalist>
                  </label>
                  <label style={{ fontSize: 11 }}>Job Title *<input required className="workspace-input" value={editEmp.job_title || ""} onChange={(e) => setEditEmp({ ...editEmp, job_title: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Employment Type
                    <select className="workspace-input" value={editEmp.employment_type || "full_time"} onChange={(e) => setEditEmp({ ...editEmp, employment_type: e.target.value })}>
                      {EMPLOYMENT_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </label>
                  <label style={{ fontSize: 11 }}>Platform Role (20 RBAC roles)
                    <select className="workspace-input" value={editEmp.assigned_role || "employee"} onChange={(e) => setEditEmp({ ...editEmp, assigned_role: e.target.value })}>
                      {ROLE_CATEGORIES.map((cat) => (
                        <optgroup key={cat} label={ROLE_CATEGORY_LABELS[cat]}>
                          {ROLE_CATALOG.filter((r) => r.category === cat).map((r) => (
                            <option key={r.key} value={r.key}>{r.label}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <label style={{ fontSize: 11 }}>Status
                    <select className="workspace-input" value={editEmp.status || "active"} onChange={(e) => setEditEmp({ ...editEmp, status: e.target.value })}>
                      <option value="active">Active</option>
                      <option value="on_leave">On Leave</option>
                      <option value="suspended">Suspended</option>
                      <option value="terminated">Terminated</option>
                    </select>
                  </label>
                  <label style={{ fontSize: 11 }}>Start Date *<input required type="date" className="workspace-input" value={editEmp.start_date || ""} onChange={(e) => setEditEmp({ ...editEmp, start_date: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Probation End<input type="date" className="workspace-input" value={editEmp.probation_end_date || ""} onChange={(e) => setEditEmp({ ...editEmp, probation_end_date: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>End / Termination Date<input type="date" className="workspace-input" value={editEmp.end_date || ""} onChange={(e) => setEditEmp({ ...editEmp, end_date: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Work Location<input className="workspace-input" value={editEmp.work_location || ""} onChange={(e) => setEditEmp({ ...editEmp, work_location: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Reporting To<input className="workspace-input" value={editEmp.reporting_to || ""} onChange={(e) => setEditEmp({ ...editEmp, reporting_to: e.target.value })} /></label>
                </div>
              </div>

              <div>
                <h3 style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9dd8c6", marginBottom: 8 }}>4. MONTHLY COMPENSATION &amp; STATUTORY DEDUCTIONS</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
                  <label style={{ fontSize: 11 }}>Pay Currency
                    <select className="workspace-input" value={editEmp.pay_currency || repCur} onChange={(e) => setEditEmp({ ...editEmp, pay_currency: e.target.value })}>
                      {[...new Set([...txCurrencies, "USD", "ZWG", "ZAR", "GBP", "EUR"])].map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label style={{ fontSize: 11 }}>Base Salary<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.base_salary ?? 0} onChange={(e) => setEditEmp({ ...editEmp, base_salary: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Housing Allowance<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.housing_allowance ?? 0} onChange={(e) => setEditEmp({ ...editEmp, housing_allowance: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Transport Allowance<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.transport_allowance ?? 0} onChange={(e) => setEditEmp({ ...editEmp, transport_allowance: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Other Allowance<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.other_allowance ?? 0} onChange={(e) => setEditEmp({ ...editEmp, other_allowance: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Default Bonus<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.default_bonus ?? 0} onChange={(e) => setEditEmp({ ...editEmp, default_bonus: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>OT Hourly Rate<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.overtime_hourly_rate ?? 0} onChange={(e) => setEditEmp({ ...editEmp, overtime_hourly_rate: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>PAYE Rate (%)<input type="number" step="0.01" min="0" max="60" className="workspace-input" value={editEmp.paye_rate ?? 0} onChange={(e) => setEditEmp({ ...editEmp, paye_rate: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Fixed PAYE Override<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.paye_fixed ?? 0} onChange={(e) => setEditEmp({ ...editEmp, paye_fixed: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>AIDS Levy (% of PAYE)<input type="number" step="0.01" min="0" max="20" className="workspace-input" value={editEmp.aids_levy_rate ?? 3} onChange={(e) => setEditEmp({ ...editEmp, aids_levy_rate: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>NSSA Employee (%)<input type="number" step="0.01" min="0" max="25" className="workspace-input" value={editEmp.nssa_employee_rate ?? 4.5} onChange={(e) => setEditEmp({ ...editEmp, nssa_employee_rate: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>NSSA Employer (%)<input type="number" step="0.01" min="0" max="25" className="workspace-input" value={editEmp.nssa_employer_rate ?? 4.5} onChange={(e) => setEditEmp({ ...editEmp, nssa_employer_rate: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>NSSA Ceiling (0=none)<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.nssa_ceiling ?? 700} onChange={(e) => setEditEmp({ ...editEmp, nssa_ceiling: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Medical Aid (EE)<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.medical_aid_employee ?? 0} onChange={(e) => setEditEmp({ ...editEmp, medical_aid_employee: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Medical Aid (ER)<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.medical_aid_employer ?? 0} onChange={(e) => setEditEmp({ ...editEmp, medical_aid_employer: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Pension EE (%)<input type="number" step="0.01" min="0" max="30" className="workspace-input" value={editEmp.pension_employee_rate ?? 0} onChange={(e) => setEditEmp({ ...editEmp, pension_employee_rate: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Pension ER (%)<input type="number" step="0.01" min="0" max="30" className="workspace-input" value={editEmp.pension_employer_rate ?? 0} onChange={(e) => setEditEmp({ ...editEmp, pension_employer_rate: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Staff Loan Recovery<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.loan_deduction ?? 0} onChange={(e) => setEditEmp({ ...editEmp, loan_deduction: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Other Deduction<input type="number" step="0.01" min="0" className="workspace-input" value={editEmp.other_deduction ?? 0} onChange={(e) => setEditEmp({ ...editEmp, other_deduction: e.target.value })} /></label>
                </div>
                <div style={{ display: "flex", gap: 18, marginTop: 10, fontSize: 12 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input type="checkbox" checked={Boolean(editEmp.apply_aids_levy)} onChange={(e) => setEditEmp({ ...editEmp, apply_aids_levy: e.target.checked })} /> Apply AIDS Levy on PAYE
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input type="checkbox" checked={Boolean(editEmp.tax_exempt)} onChange={(e) => setEditEmp({ ...editEmp, tax_exempt: e.target.checked })} /> Tax Exempt (no PAYE/AIDS Levy)
                  </label>
                </div>
              </div>

              <div>
                <h3 style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9dd8c6", marginBottom: 8 }}>5. BANK &amp; MOBILE-MONEY PAYOUT DETAILS</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
                  <label style={{ fontSize: 11 }}>Payment Method
                    <select className="workspace-input" value={editEmp.payment_method || "bank_transfer"} onChange={(e) => setEditEmp({ ...editEmp, payment_method: e.target.value })}>
                      {PAYMENT_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </label>
                  <label style={{ fontSize: 11 }}>Bank Name<input className="workspace-input" value={editEmp.bank_name || ""} onChange={(e) => setEditEmp({ ...editEmp, bank_name: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Branch<input className="workspace-input" value={editEmp.bank_branch || ""} onChange={(e) => setEditEmp({ ...editEmp, bank_branch: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Account Holder Name<input className="workspace-input" value={editEmp.bank_account_name || ""} onChange={(e) => setEditEmp({ ...editEmp, bank_account_name: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Bank Account Number<input className="workspace-input" value={editEmp.bank_account_number || ""} onChange={(e) => setEditEmp({ ...editEmp, bank_account_number: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>SWIFT / IBAN<input className="workspace-input" value={editEmp.bank_swift_iban || ""} onChange={(e) => setEditEmp({ ...editEmp, bank_swift_iban: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Mobile Money Wallet No.<input className="workspace-input" value={editEmp.mobile_money_number || ""} onChange={(e) => setEditEmp({ ...editEmp, mobile_money_number: e.target.value })} /></label>
                  <label style={{ fontSize: 11, gridColumn: "1 / -1" }}>Internal HR / Contract Notes<textarea rows={2} className="workspace-input" value={editEmp.notes || ""} onChange={(e) => setEditEmp({ ...editEmp, notes: e.target.value })} /></label>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="exec-button ghost" onClick={() => setEditEmp(null)}>Cancel</button>
                <button type="submit" className="exec-button primary" disabled={busy}>
                  {busy ? "Saving..." : editEmp.id ? "Save Changes" : "Create Employee"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ===================== MODAL: LINK PLATFORM ACCESS ===================== */}
      {linkEmp && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(5,10,16,0.78)", zIndex: 90, display: "flex", justifyContent: "center", alignItems: "center", padding: 14 }}>
          <form onSubmit={linkAccessSubmit} className="panel" style={{ width: "min(520px, 100%)", background: "#0d1620", border: "1px solid #26394c" }}>
            <div className="panel-header">
              <div>
                <h2>Link Platform Access — {linkEmp.full_name}</h2>
                <p>Grants role-based access &amp; unlocks self-service payslips at <code>/manage/payslips</code></p>
              </div>
              <button type="button" className="exec-button ghost" onClick={() => setLinkEmp(null)}><X size={14} /></button>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 12 }}>
              <label style={{ fontSize: 12 }}>Registered User Account
                <select className="workspace-input" value={linkProfileId} onChange={(e) => setLinkProfileId(e.target.value)}>
                  <option value="">— Unlinked (no login attached) —</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.email}) · current: {roleLabel(p.role)}{p.is_suspended ? " [SUSPENDED]" : ""}
                    </option>
                  ))}
                </select>
              </label>
              {linkProfileId && (
                <>
                  <label style={{ fontSize: 12 }}>Sync Platform Role
                    <select className="workspace-input" value={linkRole} onChange={(e) => setLinkRole(e.target.value as Role)}>
                      {ROLE_CATEGORIES.map((cat) => (
                        <optgroup key={cat} label={ROLE_CATEGORY_LABELS[cat]}>
                          {ROLE_CATALOG.filter((r) => r.category === cat).map((r) => (
                            <option key={r.key} value={r.key}>{r.label}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                    <input type="checkbox" checked={linkSuspend} onChange={(e) => setLinkSuspend(e.target.checked)} /> Suspend user login (keeps payroll history intact)
                  </label>
                </>
              )}
              <p style={{ fontSize: 11, color: "#8b98a9" }}>
                Have a new employee who hasn&apos;t signed up yet? Ask them to register with <strong>{linkEmp.email}</strong> on the sign-up page, then select them here to assign their role and link their payslips. Fine-tune per-role module toggles inside{" "}
                <Link href="/admin/users" style={{ color: "#9dd8c6", textDecoration: "underline" }}>People &amp; Access</Link>.
              </p>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="exec-button ghost" onClick={() => setLinkEmp(null)}>Cancel</button>
                <button type="submit" className="exec-button primary" disabled={busy}>{busy ? "Saving..." : "Update Access"}</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ===================== MODAL: NEW MONTHLY PAYROLL RUN ===================== */}
      {newRunOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(5,10,16,0.78)", zIndex: 90, display: "flex", justifyContent: "center", alignItems: "center", padding: 14 }}>
          <form onSubmit={createRunSubmit} className="panel" style={{ width: "min(520px, 100%)", background: "#0d1620", border: "1px solid #26394c" }}>
            <div className="panel-header">
              <div>
                <h2>Create Monthly Payroll Run</h2>
                <p>Auto-populates active employees and computes PAYE, AIDS Levy, NSSA &amp; Net Pay</p>
              </div>
              <button type="button" className="exec-button ghost" onClick={() => setNewRunOpen(false)}><X size={14} /></button>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <label style={{ fontSize: 12 }}>Payroll Month *<input required type="month" className="workspace-input" value={nrMonth} onChange={(e) => setNrMonth(e.target.value)} /></label>
                <label style={{ fontSize: 12 }}>Currency *
                  <select className="workspace-input" value={nrCurrency} onChange={(e) => setNrCurrency(e.target.value)}>
                    {[...new Set([...txCurrencies, "USD", "ZWG"])].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              </div>
              <label style={{ fontSize: 12 }}>Pay Date *<input required type="date" className="workspace-input" value={nrPayDate} onChange={(e) => setNrPayDate(e.target.value)} /></label>
              <label style={{ fontSize: 12 }}>Custom Title (optional)<input className="workspace-input" placeholder={`Monthly Payroll — ${nrMonth} (${nrCurrency})`} value={nrTitle} onChange={(e) => setNrTitle(e.target.value)} /></label>
              {nrCurrency !== repCur && (
                <div style={{ padding: 10, background: "#11202e", borderRadius: 8, display: "grid", gap: 8 }}>
                  <strong style={{ fontSize: 11, color: "#9dd8c6" }}>IAS 21 Multi-Currency FX Rate ({nrCurrency} → {repCur})</strong>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <label style={{ fontSize: 11 }}>Spot Rate *<input required type="number" step="0.000001" min="0.000001" className="workspace-input" value={nrFxRate} onChange={(e) => setNrFxRate(e.target.value)} /></label>
                    <label style={{ fontSize: 11 }}>Direction
                      <select className="workspace-input" value={nrFxQuote} onChange={(e) => setNrFxQuote(e.target.value as any)}>
                        <option value="tx_per_reporting">1 {repCur} = X {nrCurrency}</option>
                        <option value="reporting_per_tx">1 {nrCurrency} = X {repCur}</option>
                      </select>
                    </label>
                  </div>
                  <label style={{ fontSize: 11 }}>Rate Source *<input required className="workspace-input" value={nrFxSource} onChange={(e) => setNrFxSource(e.target.value)} /></label>
                </div>
              )}
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                <input type="checkbox" checked={nrIncludeStaff} onChange={(e) => setNrIncludeStaff(e.target.checked)} />
                Auto-populate all active {nrCurrency} employees ({employees.filter((e) => e.status === "active" && e.pay_currency === nrCurrency).length} active)
              </label>
              <label style={{ fontSize: 12 }}>Notes<textarea rows={2} className="workspace-input" value={nrNotes} onChange={(e) => setNrNotes(e.target.value)} /></label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="exec-button ghost" onClick={() => setNewRunOpen(false)}>Cancel</button>
                <button type="submit" className="exec-button primary" disabled={busy}>{busy ? "Generating..." : "Create Draft Run"}</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ===================== MODAL: ADD / EDIT PAYSLIP LINE ===================== */}
      {editItem && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(5,10,16,0.78)", zIndex: 90, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: "24px 12px" }}>
          <form onSubmit={saveItemSubmit} className="panel" style={{ width: "min(820px, 100%)", margin: "auto", background: "#0d1620", border: "1px solid #26394c" }}>
            <div className="panel-header">
              <div>
                <h2>{editItem.id ? `Edit Payslip — ${editItem.full_name}` : "Add Employee Payslip Line"}</h2>
                <p>Server-side recalculation keeps run totals strictly balanced</p>
              </div>
              <button type="button" className="exec-button ghost" onClick={() => setEditItem(null)}><X size={14} /></button>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 14 }}>
              {itemPreview && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, padding: 10, background: "#11202e", borderRadius: 8, fontSize: 12 }}>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Gross Pay</small><strong>{fmtMoney(itemPreview.gross)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Deductions</small><strong>{fmtMoney(itemPreview.ded)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Net Pay</small><strong style={{ color: "#9dd8c6" }}>{fmtMoney(itemPreview.net)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Employer</small><strong>{fmtMoney(itemPreview.er)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Cost to Co.</small><strong>{fmtMoney(itemPreview.ctc)}</strong></div>
                </div>
              )}
              {!editItem.id && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
                  <label style={{ fontSize: 11 }}>Pick Registered Employee
                    <select
                      className="workspace-input"
                      value={editItem.employee_id || ""}
                      onChange={(e) => {
                        const emp = employees.find((x) => x.id === e.target.value);
                        if (!emp) { setEditItem({ ...editItem, employee_id: "" }); return; }
                        const p = previewEmployeeCompensation(emp);
                        setEditItem({
                          ...editItem,
                          employee_id: emp.id,
                          employee_code: emp.employee_code,
                          full_name: emp.full_name,
                          email: emp.email,
                          department: emp.department,
                          job_title: emp.job_title,
                          basic_salary: emp.base_salary,
                          housing_allowance: emp.housing_allowance,
                          transport_allowance: emp.transport_allowance,
                          other_allowance: emp.other_allowance,
                          bonus: emp.default_bonus,
                          paye_tax: p.paye,
                          aids_levy: p.aids,
                          nssa_employee: p.nssaEe,
                          nssa_employer: p.nssaEr,
                          medical_aid_employee: emp.medical_aid_employee,
                          medical_aid_employer: emp.medical_aid_employer,
                          pension_employee: p.penEe,
                          pension_employer: p.penEr,
                          loan_deduction: emp.loan_deduction,
                          other_deduction: emp.other_deduction,
                        });
                      }}
                    >
                      <option value="">— Manual / ad-hoc entry —</option>
                      {employees.map((x) => <option key={x.id} value={x.id}>{x.employee_code} · {x.full_name} ({x.pay_currency})</option>)}
                    </select>
                  </label>
                  <label style={{ fontSize: 11 }}>Full Name *<input required className="workspace-input" value={editItem.full_name || ""} onChange={(e) => setEditItem({ ...editItem, full_name: e.target.value })} /></label>
                  <label style={{ fontSize: 11 }}>Employee Code<input className="workspace-input" value={editItem.employee_code || ""} onChange={(e) => setEditItem({ ...editItem, employee_code: e.target.value })} /></label>
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 8 }}>
                {[
                  ["standard_days", "Std Days"], ["days_worked", "Days Worked"],
                  ["basic_salary", "Basic Salary"], ["housing_allowance", "Housing Allow"],
                  ["transport_allowance", "Transport Allow"], ["other_allowance", "Other Allow"],
                  ["overtime_hours", "Overtime Hrs"], ["overtime_pay", "Overtime Pay"],
                  ["bonus", "Bonus"], ["commission", "Commission"], ["reimbursements", "Reimbursements"],
                  ["paye_tax", "PAYE Tax"], ["aids_levy", "AIDS Levy"], ["nssa_employee", "NSSA (EE)"],
                  ["medical_aid_employee", "Medical Aid (EE)"], ["pension_employee", "Pension (EE)"],
                  ["loan_deduction", "Loan Recovery"], ["unpaid_leave_deduction", "Unpaid Leave"],
                  ["other_deduction", "Other Deduction"], ["nssa_employer", "NSSA (ER)"],
                  ["medical_aid_employer", "Medical Aid (ER)"], ["pension_employer", "Pension (ER)"],
                ].map(([k, lbl]) => (
                  <label key={k} style={{ fontSize: 11 }}>
                    {lbl}
                    <input type="number" step="0.01" min="0" className="workspace-input" value={editItem[k] ?? 0} onChange={(e) => setEditItem({ ...editItem, [k]: e.target.value })} />
                  </label>
                ))}
              </div>
              <label style={{ fontSize: 11 }}>Payslip Note<input className="workspace-input" value={editItem.notes || ""} onChange={(e) => setEditItem({ ...editItem, notes: e.target.value })} /></label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="exec-button ghost" onClick={() => setEditItem(null)}>Cancel</button>
                <button type="submit" className="exec-button primary" disabled={busy}>{busy ? "Saving..." : "Save Payslip Line"}</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ===================== MODAL: DRAFT GL ACCRUAL JOURNAL ===================== */}
      {accrualModalOpen && selectedRun && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(5,10,16,0.78)", zIndex: 90, display: "flex", justifyContent: "center", alignItems: "center", padding: 14 }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await runRpc(
                "prepare_payroll_accrual_journal",
                {
                  p_run_id: selectedRun.id,
                  p_accounts: {
                    salary_expense_account_id: glSalExp,
                    allowance_expense_account_id: glAllowExp || glSalExp,
                    employer_contrib_expense_account_id: glErExp || glSalExp,
                    net_pay_liability_account_id: glNetLiab,
                    paye_liability_account_id: glPayeLiab || glNetLiab,
                    nssa_liability_account_id: glNssaLiab || glPayeLiab || glNetLiab,
                    other_deductions_liability_account_id: glOthLiab || glNetLiab,
                  },
                },
                "Balanced IAS 19 payroll accrual journal drafted! Approve & execute it in Accounting Controls to post to the General Ledger.",
              );
              if (res.ok) setAccrualModalOpen(false);
            }}
            className="panel"
            style={{ width: "min(560px, 100%)", background: "#0d1620", border: "1px solid #26394c" }}
          >
            <div className="panel-header">
              <div>
                <h2>Draft Payroll Accrual Journal ({selectedRun.run_code})</h2>
                <p>Dr Payroll Expenses ({selectedRun.currency} {fmtMoney(Number(selectedRun.total_cost_to_company || 0))}) = Cr Payables ({selectedRun.currency} {fmtMoney(Number(selectedRun.total_cost_to_company || 0))})</p>
              </div>
              <button type="button" className="exec-button ghost" onClick={() => setAccrualModalOpen(false)}><X size={14} /></button>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 10 }}>
              {(!expenseAccounts.length || !liabilityAccounts.length) && (
                <p className="error-note">
                  Seed and activate your Payroll Expense (6120–6160) and Liability (2210–2260) accounts under{" "}
                  <Link href="/finance/accounting" style={{ textDecoration: "underline", color: "#fff" }}>Accounting → Chart of Accounts</Link> first.
                </p>
              )}
              <label style={{ fontSize: 12 }}>Salaries &amp; Wages Expense (Dr) *
                <select required className="workspace-input" value={glSalExp} onChange={(e) => setGlSalExp(e.target.value)}>
                  <option value="">-- Select Expense Account --</option>
                  {expenseAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12 }}>Allowances Expense (Dr — optional, defaults to Salaries)
                <select className="workspace-input" value={glAllowExp} onChange={(e) => setGlAllowExp(e.target.value)}>
                  <option value="">Same as Salaries Expense</option>
                  {expenseAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12 }}>Employer NSSA / Benefits Expense (Dr)
                <select className="workspace-input" value={glErExp} onChange={(e) => setGlErExp(e.target.value)}>
                  <option value="">Same as Salaries Expense</option>
                  {expenseAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12 }}>Net Salaries Payable (Cr) *
                <select required className="workspace-input" value={glNetLiab} onChange={(e) => setGlNetLiab(e.target.value)}>
                  <option value="">-- Select Current Liability --</option>
                  {liabilityAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12 }}>PAYE &amp; AIDS Levy Payable — ZIMRA (Cr)
                <select className="workspace-input" value={glPayeLiab} onChange={(e) => setGlPayeLiab(e.target.value)}>
                  <option value="">Same as Net Salaries Payable</option>
                  {liabilityAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12 }}>NSSA Contributions Payable (Cr)
                <select className="workspace-input" value={glNssaLiab} onChange={(e) => setGlNssaLiab(e.target.value)}>
                  <option value="">Same as PAYE Payable</option>
                  {liabilityAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12 }}>Medical Aid, Pension &amp; Other Deductions Payable (Cr)
                <select className="workspace-input" value={glOthLiab} onChange={(e) => setGlOthLiab(e.target.value)}>
                  <option value="">Same as Net Salaries Payable</option>
                  {liabilityAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                </select>
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
                <button type="button" className="exec-button ghost" onClick={() => setAccrualModalOpen(false)}>Cancel</button>
                <button type="submit" className="exec-button primary" disabled={busy || !glSalExp || !glNetLiab}>
                  {busy ? "Drafting..." : "Create Draft Journal"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ===================== MODAL: DRAFT SALARY PAYOUT JOURNAL ===================== */}
      {payModalOpen && selectedRun && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(5,10,16,0.78)", zIndex: 90, display: "flex", justifyContent: "center", alignItems: "center", padding: 14 }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await runRpc(
                "prepare_payroll_payment_journal",
                {
                  p_run_id: selectedRun.id,
                  p_cash_account_id: payCashAcct,
                  p_payment_date: payDate,
                  p_payment_ref: payRef,
                },
                "Salary payout journal drafted! Executing it in Accounting Controls marks payroll paid, notifies linked employees, and updates Cash Flow (IAS 7).",
              );
              if (res.ok) setPayModalOpen(false);
            }}
            className="panel"
            style={{ width: "min(480px, 100%)", background: "#0d1620", border: "1px solid #26394c" }}
          >
            <div className="panel-header">
              <div>
                <h2>Draft Salary Disbursement Journal</h2>
                <p>Dr Net Salaries Payable · Cr Cash / Bank ({selectedRun.currency} {fmtMoney(Number(selectedRun.total_net || 0))})</p>
              </div>
              <button type="button" className="exec-button ghost" onClick={() => setPayModalOpen(false)}><X size={14} /></button>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 12 }}>
              <label style={{ fontSize: 12 }}>Paid From (Bank / Cash / Mobile Wallet) *
                <select required className="workspace-input" value={payCashAcct} onChange={(e) => setPayCashAcct(e.target.value)}>
                  <option value="">-- Select Cash / Bank Account --</option>
                  {cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12 }}>Disbursement Date *<input required type="date" className="workspace-input" value={payDate} onChange={(e) => setPayDate(e.target.value)} /></label>
              <label style={{ fontSize: 12 }}>Bank Batch / Reference<input className="workspace-input" value={payRef} onChange={(e) => setPayRef(e.target.value)} /></label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="exec-button ghost" onClick={() => setPayModalOpen(false)}>Cancel</button>
                <button type="submit" className="exec-button primary" disabled={busy || !payCashAcct}>
                  {busy ? "Drafting..." : "Create Payout Journal"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
