"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  Pencil,
  Eye,
  X,
  Save,
  Check,
  Copy,
  Printer,
  Download,
  FileSpreadsheet,
  Mail,
  MessageCircle,
  ArrowRightLeft,
} from "lucide-react";
import Link from "next/link";
import { modules, type Field } from "@/lib/management/registry";
import { customerLabel, type FinanceCustomer } from "@/lib/management/customer";
import { saveRecord, recordApproval } from "@/lib/management/actions";
import type { DocumentBrand } from "@/lib/documents/brand";
import type { AccountRow } from "@/lib/accounting/engine";
import {
  buildShareText,
  downloadCsv,
  downloadExcel,
  formatMoneyLabel,
  openPrintableDocument,
  shareViaEmail,
  shareViaWhatsApp,
  type PrintableDocument,
} from "@/lib/documents/export";
import SubledgerJournalModal, { type SubledgerTarget } from "@/components/workspace/SubledgerJournalModal";
import Fields from "./Fields";

const FINANCE_DOC_META: Record<
  string,
  { badge: string; title: string; numberKey: string; includePayments: boolean; amountLabel: string }
> = {
  invoices: {
    badge: "OFFICIAL INVOICE",
    title: "Client Invoice",
    numberKey: "invoice_no",
    includePayments: true,
    amountLabel: "Invoice Total",
  },
  quotes: {
    badge: "OFFICIAL QUOTATION",
    title: "Service Quotation",
    numberKey: "quote_no",
    includePayments: true,
    amountLabel: "Quoted Amount",
  },
  receipts: {
    badge: "PAYMENT RECEIPT",
    title: "Official Payment Receipt",
    numberKey: "receipt_no",
    includePayments: false,
    amountLabel: "Amount Received",
  },
  expenses: {
    badge: "EXPENSE VOUCHER",
    title: "Expense & Payable Voucher",
    numberKey: "expense_no",
    includePayments: false,
    amountLabel: "Expense Amount",
  },
};

function projectFieldValues(fields: Field[], row: any): Record<string, unknown> {
  const v: Record<string, unknown> = {};
  for (const f of fields) {
    v[f.key] =
      row?.[f.key] ??
      (f.type === "checkbox"
        ? false
        : f.type === "select"
          ? (f.options?.[0] ?? "")
          : f.key === "required_approvals"
            ? 2
            : f.key === "version"
              ? "1.0"
              : "");
  }
  return v;
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function humanLabel(key: string): string {
  return key
    .replace(/_placeholder/g, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function EntityManager({
  entity,
  rows,
  approvals = [],
  reviews = [],
  brand,
  accounts = [],
  journals = [],
  accountingConfig,
  linkedCustomers = [],
}: {
  entity: string;
  rows: any[];
  approvals?: any[];
  reviews?: any[];
  brand?: DocumentBrand;
  accounts?: AccountRow[];
  journals?: { id: string; journal_no: string; status: string; currency?: string; entry_date?: string }[];
  linkedCustomers?: FinanceCustomer[];
  accountingConfig?: { reportingCurrency: string; precision: number; fxRateSource: string };
}) {
  const def = modules[entity];
  const editable = def.fields.length > 0;
  const docMeta = FINANCE_DOC_META[entity];
  const isPostingSubledger = ["invoices", "receipts", "expenses"].includes(entity);
  const canPostToGl = isPostingSubledger && accounts.length > 0;
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const journalMap = new Map(journals.map((j) => [j.id, j]));
  const [chosenCustomers, setChosenCustomers] = useState<FinanceCustomer[]>([]);
  const customers = [...chosenCustomers, ...linkedCustomers];
  const customerMap = new Map(customers.map((customer) => [customer.id, customer]));
  const hasCustomer = entity === "quotes" || entity === "invoices";
  const [q, setQ] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [isError, setIsError] = useState(false);
  const [reason, setReason] = useState("");
  const [glTarget, setGlTarget] = useState<SubledgerTarget | null>(null);
  const [glBanner, setGlBanner] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const dialogBody = useRef<HTMLDivElement>(null);
  const formId = `entity-form-${entity}`;
  const router = useRouter();

  function formatResolvedCell(key: string, value: unknown): string {
    if (key === "student_id" && typeof value === "string" && customerMap.has(value)) {
      return customerLabel(customerMap.get(value)!);
    }
    if ((key === "debit_account_id" || key === "credit_account_id") && typeof value === "string" && value) {
      const a = accountMap.get(value);
      return a ? `${a.account_code} · ${a.account_name}` : value;
    }
    if (key === "journal_id" && typeof value === "string" && value) {
      const j = journalMap.get(value);
      return j ? `${j.journal_no} (${j.status})` : value;
    }
    return formatCell(value);
  }

  function isRowEligibleForGl(r: any): boolean {
    const st = String(r.status || "");
    const amt = Number(r.amount || 0);
    if (!Number.isFinite(amt) || amt <= 0) return false;
    if (entity === "invoices") return ["sent", "paid", "overdue"].includes(st);
    if (entity === "receipts") return st === "verified";
    if (entity === "expenses") return ["approved", "paid"].includes(st);
    return false;
  }

  function toSubledgerTarget(r: any): SubledgerTarget {
    const repCur = accountingConfig?.reportingCurrency || "USD";
    const today = new Date().toISOString().slice(0, 10);
    if (entity === "invoices") {
      return {
        entity: "invoice",
        id: r.id,
        docNo: r.invoice_no || r.id.slice(0, 8),
        amount: Number(r.amount || 0),
        currency: String(r.currency || repCur).toUpperCase(),
        defaultDate: r.due_date || today,
        debitAccountId: r.debit_account_id,
        creditAccountId: r.credit_account_id,
        description: `Invoice ${r.invoice_no} (${r.status})`,
      };
    }
    if (entity === "receipts") {
      return {
        entity: "receipt",
        id: r.id,
        docNo: r.receipt_no || r.id.slice(0, 8),
        amount: Number(r.amount || 0),
        currency: String(r.currency || repCur).toUpperCase(),
        defaultDate: r.payment_date || today,
        debitAccountId: r.debit_account_id,
        creditAccountId: r.credit_account_id,
        description: `Verified receipt ${r.receipt_no}${r.method ? ` via ${r.method}` : ""}${r.transaction_reference ? ` (Ref: ${r.transaction_reference})` : ""}`,
      };
    }
    return {
      entity: "expense",
      id: r.id,
      docNo: r.expense_no || r.id.slice(0, 8),
      amount: Number(r.amount || 0),
      currency: String(r.currency || repCur).toUpperCase(),
      defaultDate: r.expense_date || today,
      debitAccountId: r.debit_account_id,
      creditAccountId: r.credit_account_id,
      description: `Expense ${r.expense_no} — ${r.category || r.description || ""}`.trim(),
    };
  }

  const filtered = rows.filter((r) =>
    [...def.columns, ...(hasCustomer ? ["student_id"] : [])]
      .map((k) => formatResolvedCell(k, r[k]))
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );

  const exportKeys = Array.from(
    new Set([
      ...def.columns,
      ...def.fields.map((f) => f.key),
      ...(def.detailColumns || []),
      "workspace_revision",
      "id",
    ]),
  );

  const detailKeys = Array.from(new Set([...def.columns, ...(def.detailColumns || [])]));

  function buildRecordPrintable(row: any): PrintableDocument {
    const primaryNo = String(
      (docMeta ? row[docMeta.numberKey] : row[def.columns[0]]) || row.id?.slice(0, 8) || "RECORD",
    );
    const status = row.status ? String(row.status) : row.workflow_state ? String(row.workflow_state) : undefined;
    const isDraft = status === "draft" || status === "pending";

    if (docMeta) {
      const money = formatMoneyLabel(row.amount, row.currency);
      const meta: { label: string; value: string }[] = [
        { label: "Document No.", value: primaryNo },
        { label: "Currency", value: String(row.currency || "USD") },
        { label: "Status", value: status ? status.toUpperCase() : "—" },
        { label: "Revision", value: String(row.workspace_revision ?? 1) },
      ];
      if (entity === "invoices") {
        meta.push(
          { label: "Due Date", value: formatCell(row.due_date) },
          { label: "Customer", value: formatCell(customerMap.get(row.student_id)?.full_name) },
          { label: "Customer Profile ID", value: formatCell(customerMap.get(row.student_id)?.student_code || row.student_id) },
        );
      } else if (entity === "quotes") {
        meta.push(
          { label: "Valid Until", value: formatCell(row.validity_until) },
          { label: "Customer", value: formatCell(customerMap.get(row.student_id)?.full_name) },
          { label: "Customer Profile ID", value: formatCell(customerMap.get(row.student_id)?.student_code || row.student_id) },
        );
      } else if (entity === "receipts") {
        meta.push(
          { label: "Payment Date", value: formatCell(row.payment_date) },
          { label: "Payment Method", value: formatCell(row.method) },
          { label: "Transaction Reference", value: formatCell(row.transaction_reference) },
          { label: "Linked Invoice ID", value: formatCell(row.invoice_id) },
          { label: "Verified By", value: row.verified_by ? String(row.verified_by).slice(0, 8) : "Pending" },
          { label: "Verified At", value: row.verified_at ? new Date(row.verified_at).toLocaleString("en-GB") : "Pending" },
        );
      } else if (entity === "expenses") {
        meta.push(
          { label: "Expense Date", value: formatCell(row.expense_date) },
          { label: "Category", value: formatCell(row.category) },
          { label: "Paid From", value: formatCell(row.paid_from) },
        );
      }

      const lineDesc =
        entity === "expenses"
          ? String(row.description || row.category || "Recorded operating expense")
          : entity === "receipts"
            ? `Payment received via ${row.method || "manual method"}${row.transaction_reference ? ` (Ref: ${row.transaction_reference})` : ""}`
            : entity === "quotes"
              ? `Written quotation for agreed academic support scope (Ref: ${primaryNo})`
              : `Academic support invoice per agreed written scope (Ref: ${primaryNo})`;

      const sigs =
        entity === "receipts"
          ? [
              { label: "Issued / Verified By", value: row.verified_by ? `User ${String(row.verified_by).slice(0, 8)}` : "Pending staff verification" },
              { label: "Verification Timestamp", value: row.verified_at ? new Date(row.verified_at).toLocaleString("en-GB") : "Not yet verified" },
            ]
          : [
              { label: "Prepared By", value: "Finance / Accounts Office" },
              { label: "Authorised By", value: "Partnership Management" },
            ];

      return {
        filename: `asp-${entity.replace(/s$/, "")}-${primaryNo}`,
        badge: docMeta.badge,
        title: docMeta.title,
        subtitle: def.description,
        documentNo: primaryNo,
        status,
        isDraft,
        brand,
        highlightAmount: {
          label: docMeta.amountLabel,
          value: money,
          note:
            entity === "quotes" && row.validity_until
              ? `Valid until ${row.validity_until}`
              : entity === "invoices" && row.due_date
                ? `Due ${row.due_date}`
                : entity === "receipts"
                  ? status === "verified"
                    ? "Verified manual reference"
                    : "Pending verification"
                  : undefined,
        },
        meta,
        tables: [
          {
            caption: "Document Summary",
            headers: ["Reference", "Description", "Currency", "Amount"],
            numericColumns: [3],
            rows: [
              [
                primaryNo,
                lineDesc,
                String(row.currency || "USD"),
                row.amount !== null && row.amount !== undefined && row.amount !== ""
                  ? Number(row.amount).toLocaleString("en-GB", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })
                  : "Not supplied",
              ],
            ],
            totalsRow: ["", "TOTAL", String(row.currency || "USD"), money],
          },
        ],
        signatures: sigs,
        includePaymentMethods: docMeta.includePayments,
        disclaimer:
          entity === "quotes"
            ? "This quotation is subject to written acceptance and does not represent an invoice or revenue recognition."
            : entity === "receipts"
              ? "Official manual payment verification record. No PIN, password, OTP, or full card number is recorded."
              : "Issued by Academic Support Platform. Verify authenticity directly using published official contact details.",
      };
    }

    // Generic branded single-record printable document (orders, enquiries, complaints, policies, services, decisions, etc.)
    const allFields = Array.from(
      new Set([...def.columns, ...def.fields.map((f) => f.key), ...(def.detailColumns || [])]),
    );
    return {
      filename: `asp-${entity}-${primaryNo}`,
      badge: `${def.title.toUpperCase()} RECORD`,
      title: primaryNo,
      subtitle: def.description,
      documentNo: row.id ? String(row.id).slice(0, 8).toUpperCase() : undefined,
      status,
      isDraft,
      brand,
      meta: [
        { label: "Module", value: def.title },
        { label: "Record ID", value: String(row.id || "—") },
        { label: "Revision", value: String(row.workspace_revision ?? 1) },
      ],
      tables: [
        {
          caption: "Record Fields",
          headers: ["Field", "Value"],
          rows: allFields.map((k) => [humanLabel(k), formatCell(row[k])]),
        },
      ],
    };
  }

  function buildRecordShare(row: any): { subject: string; body: string; recipient: string } {
    const primaryNo = String(
      (docMeta ? row[docMeta.numberKey] : row[def.columns[0]]) || row.id?.slice(0, 8) || "Record",
    );
    const label = docMeta ? docMeta.title : `${def.title} Record`;
    const lines: [string, string][] = [];
    if (docMeta) {
      lines.push(["Document No.", primaryNo]);
      lines.push(["Amount", formatMoneyLabel(row.amount, row.currency)]);
      lines.push(["Status", String(row.status || "—").toUpperCase()]);
      if (row.due_date) lines.push(["Due Date", String(row.due_date)]);
      if (row.validity_until) lines.push(["Valid Until", String(row.validity_until)]);
      if (row.payment_date) lines.push(["Payment Date", String(row.payment_date)]);
      if (row.expense_date) lines.push(["Expense Date", String(row.expense_date)]);
      if (row.method) lines.push(["Payment Method", String(row.method)]);
      if (row.transaction_reference) lines.push(["Reference", String(row.transaction_reference)]);
      if (row.category) lines.push(["Category", String(row.category)]);
      if (row.description) lines.push(["Description", String(row.description)]);
      if (docMeta.includePayments && brand?.canonicalUrl) {
        lines.push(["Payment Methods", `${brand.canonicalUrl.replace(/\/$/, "")}/payments`]);
      }
    } else {
      for (const k of def.columns) {
        lines.push([humanLabel(k), formatCell(row[k])]);
      }
    }
    const brandName = brand?.name || "ACADEMIC SUPPORT PLATFORM";
    return {
      subject: `${brandName} — ${label} ${primaryNo}`,
      body: buildShareText({ brand, docLabel: label, documentNo: primaryNo, lines }),
      recipient: typeof row.email === "string" ? row.email : "",
    };
  }

  function exportRegister(kind: "csv" | "excel" | "pdf") {
    const stamp = new Date().toISOString().slice(0, 10);
    const fileBase = `asp-${entity}-register-${stamp}`;
    const headers = exportKeys.map(humanLabel);
    const matrix = filtered.map((r) =>
      exportKeys.map((k) => {
        const val = r[k];
        if (k === "amount" && val !== null && val !== undefined && val !== "") {
          const n = Number(val);
          return Number.isFinite(n) ? n : String(val);
        }
        return val ?? "";
      }),
    );

    if (kind === "csv") {
      downloadCsv(fileBase, headers, matrix);
      return;
    }
    if (kind === "excel") {
      downloadExcel(
        fileBase,
        `${def.title} Register`,
        headers,
        matrix,
        brand,
        `${filtered.length} records exported${q ? ` (filtered by "${q}")` : ""}`,
      );
      return;
    }

    const pdfKeys = def.columns;
    const numCols = pdfKeys
      .map((k, i) => (k === "amount" || k === "sort_order" ? i : -1))
      .filter((i) => i >= 0);
    openPrintableDocument({
      filename: fileBase,
      badge: `${def.title.toUpperCase()} REPORT`,
      title: `${def.title} Register`,
      subtitle: def.description,
      documentNo: `REG-${entity.toUpperCase()}-${stamp}`,
      brand,
      meta: [
        { label: "Records Included", value: String(filtered.length) },
        { label: "Total Loaded", value: String(rows.length) },
        { label: "Filter", value: q || "All records on page" },
      ],
      tables: [
        {
          caption: `${def.title} (${filtered.length})`,
          headers: pdfKeys.map(humanLabel),
          numericColumns: numCols,
          rows: filtered.map((r) =>
            pdfKeys.map((k) =>
              k === "amount" && r[k] !== null && r[k] !== undefined && r[k] !== ""
                ? Number(r[k]).toLocaleString("en-GB", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })
                : formatCell(r[k]),
            ),
          ),
        },
      ],
    });
  }

  function exportSingleSpreadsheet(row: any, kind: "csv" | "excel") {
    const primaryNo = String(
      (docMeta ? row[docMeta.numberKey] : row[def.columns[0]]) || row.id?.slice(0, 8) || "record",
    );
    const fileBase = `asp-${entity}-${primaryNo}`;
    const headers = ["Field", "Value"];
    const matrix = exportKeys.map((k) => [humanLabel(k), formatCell(row[k])]);
    if (kind === "csv") {
      downloadCsv(fileBase, headers, matrix);
    } else {
      downloadExcel(fileBase, `${def.title} ${primaryNo}`, headers, matrix, brand, def.description);
    }
  }

  function open(row: any, copy = false) {
    const v = editable ? projectFieldValues(def.fields, row) : {};
    if (copy && def.policy && row) {
      v.version = `${String(row.version)}.1`;
      v.is_active = false;
    }
    setSelected(copy || !row ? null : row);
    setValues(v);
    setFeedback("");
    setIsError(false);
    setReason("");
    setEditorOpen(true);
    dialog.current?.showModal();
    if (dialogBody.current) dialogBody.current.scrollTop = 0;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editable) return;
    setBusy(true);
    setFeedback("");
    setIsError(false);
    const payload = projectFieldValues(def.fields, values);
    const res = await saveRecord(entity, selected?.id || null, payload, selected?.workspace_revision || 0);
    if (res.ok) {
      setSelected(res.record);
      setValues(projectFieldValues(def.fields, res.record));
      setFeedback("Saved. Your authenticated account and the before/after revision were recorded.");
      setIsError(false);
      router.refresh();
    } else {
      setFeedback(res.error);
      setIsError(true);
    }
    setBusy(false);
  }

  async function approve(outcome: string) {
    if (!selected) return;
    setBusy(true);
    setFeedback("");
    setIsError(false);
    const r = await recordApproval(selected.id, selected.workspace_revision, outcome, reason);
    if (r.ok) {
      setReason("");
      setFeedback(
        "Your decision was recorded for this revision. A distinct owner must provide any additional required approval.",
      );
      setIsError(false);
      router.refresh();
    } else {
      setFeedback(r.error);
      setIsError(true);
    }
    setBusy(false);
  }

  function decisionStatus(row: any) {
    const r = reviews.find((x) => x.id === row.review_id);
    const prof = ["legal_review", "accountant_review"].includes(row.category);
    const a = approvals.filter(
      (x) =>
        x.decision_id === row.id &&
        x.decision_revision === row.workspace_revision &&
        (!prof || (r && r.outcome === "approved" && x.review_revision === r.workspace_revision)),
    );
    if (a.some((x) => x.outcome === "reject")) return "Changes requested";
    const n = a.filter((x) => x.outcome === "approve").length;
    return n >= row.required_approvals
      ? "Owner-approved revision"
      : `${n}/${row.required_approvals} owner approvals`;
  }

  return (
    <>
      <div className="module-toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
        <label className="table-search workspace-input" style={{ maxWidth: 320 }}>
          <Search size={14} />
          <input
            style={{ width: "100%" }}
            aria-label={`Search ${def.title}`}
            placeholder={`Search ${def.title.toLowerCase()}…`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <span className="table-count">{filtered.length} of {rows.length} records</span>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginLeft: "auto" }}>
          <button
            type="button"
            className="exec-button ghost"
            onClick={() => exportRegister("pdf")}
            title="Open printable view with platform logo (Save as PDF)"
          >
            <Printer size={13} /> Print / PDF
          </button>
          <button
            type="button"
            className="exec-button ghost"
            onClick={() => exportRegister("csv")}
            title="Download CSV file"
          >
            <Download size={13} /> CSV
          </button>
          <button
            type="button"
            className="exec-button ghost"
            onClick={() => exportRegister("excel")}
            title="Download styled Excel workbook (.xls)"
          >
            <FileSpreadsheet size={13} /> Excel
          </button>
          {def.create && editable && (
            <button type="button" className="exec-button primary" onClick={() => open(null)}>
              <Plus size={14} />
              Create {def.policy ? "new version" : "record"}
            </button>
          )}
        </div>
      </div>

      {glBanner && (
        <p className="governance-success" role="status" style={{ marginBottom: 14 }}>
          {glBanner}{" "}
          <Link href="/finance/accounting" style={{ color: "#9dd8c6", textDecoration: "underline" }}>
            Open Journal queue →
          </Link>
        </p>
      )}
      {entity === "quotes" && (
        <p className="quiet-note" style={{ marginBottom: 12 }}>
          <strong>Non-posting register:</strong> Quotes do not create General Ledger entries or
          revenue until accepted and converted to an issued invoice or verified receipt.
        </p>
      )}

      <div className="panel table-overflow">
        <table className="exec-table">
          <thead>
            <tr>
              {def.columns.map((k) => (
                <th key={k}>{k.replace(/_placeholder/g, "").replace(/_/g, " ").toUpperCase()}</th>
              ))}
              {hasCustomer && <th>CUSTOMER / STUDENT</th>}
              {isPostingSubledger && <th>GL JOURNAL</th>}
              {entity === "decisions" && <th>RECORDED APPROVALS</th>}
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => {
              const linkedJournal = r.journal_id ? journalMap.get(r.journal_id) : undefined;
              const eligible = isRowEligibleForGl(r);
              const needsGlJournal =
                canPostToGl && eligible && (!linkedJournal || linkedJournal.status === "cancelled");
              return (
              <tr key={r.id}>
                {def.columns.map((k, i) => (
                  <td key={k}>
                    {i === 0 ? <strong>{formatResolvedCell(k, r[k])}</strong> : formatResolvedCell(k, r[k])}
                  </td>
                ))}
                {hasCustomer && <td>{formatResolvedCell("student_id", r.student_id)}</td>}
                {isPostingSubledger && (
                  <td>
                    {linkedJournal && linkedJournal.status !== "cancelled" ? (
                      <Link
                        href="/finance/accounting"
                        className={`badge ${linkedJournal.status === "posted" ? "" : "blue"}`}
                        style={{ textDecoration: "none" }}
                        title="Inspect linked journal in Accounting Controls"
                      >
                        {linkedJournal.status.toUpperCase()} · {linkedJournal.journal_no}
                      </Link>
                    ) : r.journal_id ? (
                      <span className="badge blue">Linked</span>
                    ) : eligible ? (
                      <span className="badge amber">Unposted</span>
                    ) : (
                      <span className="badge neutral">Not eligible</span>
                    )}
                  </td>
                )}
                {entity === "decisions" && <td>{decisionStatus(r)}</td>}
                <td>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="exec-button ghost"
                      onClick={() => open(r)}
                      aria-label={`${editable ? "Edit" : "View"} ${r[def.columns[0]] ?? r.id}`}
                    >
                      {editable ? <Pencil size={12} /> : <Eye size={12} />}{" "}
                      {editable ? "Edit" : "View"}
                    </button>
                    {needsGlJournal && (
                      <button
                        type="button"
                        className="exec-button primary"
                        onClick={() => setGlTarget(toSubledgerTarget(r))}
                        title="Prepare balanced double-entry journal linked to this document"
                      >
                        <ArrowRightLeft size={12} /> → GL Journal
                      </button>
                    )}
                    <button
                      type="button"
                      className="exec-button ghost"
                      onClick={() => openPrintableDocument(buildRecordPrintable(r))}
                      aria-label={`Print or download PDF for ${r[def.columns[0]] ?? r.id}`}
                      title="Print / Save as PDF with ASP logo"
                    >
                      <Printer size={12} /> PDF
                    </button>
                    {docMeta && (
                      <>
                        <button
                          type="button"
                          className="exec-button ghost"
                          onClick={() => {
                            const s = buildRecordShare(r);
                            shareViaEmail(s.subject, s.body, s.recipient);
                          }}
                          aria-label={`Share ${r[def.columns[0]] ?? r.id} via email`}
                          title="Share via Email"
                        >
                          <Mail size={12} /> Email
                        </button>
                        <button
                          type="button"
                          className="exec-button ghost"
                          onClick={() => {
                            const s = buildRecordShare(r);
                            shareViaWhatsApp(s.body);
                          }}
                          aria-label={`Share ${r[def.columns[0]] ?? r.id} via WhatsApp`}
                          title="Share via WhatsApp"
                        >
                          <MessageCircle size={12} /> WhatsApp
                        </button>
                      </>
                    )}
                    {def.policy && editable && (
                      <button
                        type="button"
                        className="exec-button ghost"
                        onClick={() => open(r, true)}
                      >
                        <Copy size={12} />
                        New version
                      </button>
                    )}
                  </div>
                </td>
              </tr>
              );
            })}
            {!filtered.length && (
              <tr>
                <td colSpan={def.columns.length + (hasCustomer ? 1 : 0) + (entity === "decisions" ? 2 : 1) + (isPostingSubledger ? 1 : 0)}>
                  <div className="empty-state">
                    <h3>No matching records</h3>
                    <p>
                      {def.create && editable
                        ? "Create your first record using the button above."
                        : "Records appear here after intake. Use search to find an existing entry."}
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="quiet-note" style={{ marginTop: 12 }}>
        {editable
          ? "No destructive delete is exposed. Use archive/cancel/inactive states so history remains available. All PDF prints include the official platform logo."
          : "This register is read-only through the database management policy. Records remain visible for review, export, and audit."}
      </p>

      <dialog
        ref={dialog}
        onClose={() => setEditorOpen(false)}
        className="detail-dialog management-dialog"
        aria-label={`${!editable ? "View" : selected ? "Edit" : "Create"} ${def.title}`}
        onClick={(e) => {
          if (e.target === dialog.current && !busy) dialog.current?.close();
        }}
      >
        <div className="modal-header-sticky">
          <div style={{ minWidth: 0 }}>
            <p className="eyebrow" style={{ marginBottom: 4 }}>
              {editable ? "SAVED DATABASE EDITOR" : "READ-ONLY RECORD"}
            </p>
            <h2>{!editable ? "Record details" : selected ? "Edit record" : "Create record"}</h2>
            <p className="quiet-note" style={{ margin: 0 }}>{def.description}</p>
            {selected && (
              <span className="badge blue" style={{ marginTop: 6 }}>
                Revision {selected.workspace_revision}
              </span>
            )}
          </div>
          <button
            className="icon-button"
            type="button"
            disabled={busy}
            aria-label="Close editor"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>

        <div ref={dialogBody} className="modal-scroll-body">
          {selected && (
            <div
              style={{
                display: "flex",
                gap: 7,
                flexWrap: "wrap",
                padding: "0 0 14px",
                marginBottom: 14,
                borderBottom: "1px solid var(--stroke)",
              }}
            >
              <button
                type="button"
                className="exec-button ghost"
                onClick={() => openPrintableDocument(buildRecordPrintable(selected))}
              >
                <Printer size={13} /> Print / Save PDF
              </button>
              <button
                type="button"
                className="exec-button ghost"
                onClick={() => exportSingleSpreadsheet(selected, "csv")}
              >
                <Download size={13} /> CSV
              </button>
              <button
                type="button"
                className="exec-button ghost"
                onClick={() => exportSingleSpreadsheet(selected, "excel")}
              >
                <FileSpreadsheet size={13} /> Excel
              </button>
              <button
                type="button"
                className="exec-button ghost"
                onClick={() => {
                  const s = buildRecordShare(selected);
                  shareViaEmail(s.subject, s.body, s.recipient);
                }}
              >
                <Mail size={13} /> Share Email
              </button>
              <button
                type="button"
                className="exec-button ghost"
                onClick={() => {
                  const s = buildRecordShare(selected);
                  shareViaWhatsApp(s.body);
                }}
              >
                <MessageCircle size={13} /> Share WhatsApp
              </button>
            </div>
          )}

          {editable ? editorOpen && (
            <form
              id={formId}
              onSubmit={submit}
              onInvalid={(e) => {
                const target = e.target;
                if (
                  target instanceof HTMLElement &&
                  e.currentTarget.querySelector(":invalid") === target
                ) {
                  target.scrollIntoView({ block: "center", behavior: "smooth" });
                }
              }}
            >
              <Fields
                fields={def.fields}
                values={values}
                disabled={busy}
                accounts={accounts}
                customers={customers}
                onCustomerChange={(id, customer) => {
                  if (customer) setChosenCustomers((prev) => prev.some((x) => x.id === customer.id) ? prev : [...prev, customer]);
                  setValues((x) => ({ ...x, student_id: id }));
                }}
                onChange={(k, v) => setValues((x) => ({ ...x, [k]: v }))}
              />
            </form>
          ) : (
            selected && (
              <dl className="management-readonly-grid">
                {detailKeys.map((k) => (
                  <div key={k}>
                    <dt>{k.replace(/_/g, " ")}</dt>
                    <dd>{formatResolvedCell(k, selected[k])}</dd>
                  </div>
                ))}
              </dl>
            )
          )}
          {entity === "decisions" && selected && (
            <section className="management-approval">
              <h3>Your approval for revision {selected.workspace_revision}</h3>
              <p className="quiet-note">
                You can record only your own decision. Editing the proposal starts a new approval
                revision. External-review categories also require linked, recorded evidence.
              </p>
              <label>
                Reason
                <textarea
                  className="workspace-input"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <div className="management-actions">
                <button
                  type="button"
                  className="exec-button primary"
                  disabled={busy || reason.trim().length < 3}
                  onClick={() => approve("approve")}
                >
                  <Check size={14} />
                  Approve this revision
                </button>
                <button
                  type="button"
                  className="exec-button ghost"
                  disabled={busy || reason.trim().length < 3}
                  onClick={() => approve("reject")}
                >
                  Request changes
                </button>
              </div>
            </section>
          )}
        </div>

        <div className="modal-footer-sticky">
          {feedback && (
            <p
              className={`management-feedback${isError ? " is-error" : ""}`}
              role={isError ? "alert" : "status"}
            >
              {feedback}
            </p>
          )}
          <div className="modal-footer-row">
            <button
              type="button"
              className="exec-button ghost"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              {editable ? "Cancel" : "Close"}
            </button>
            {editable && (
              <button type="submit" form={formId} className="exec-button primary" disabled={busy}>
                <Save size={14} />
                {busy ? "Saving…" : "Save record"}
              </button>
            )}
          </div>
        </div>
      </dialog>
      {glTarget && (
        <SubledgerJournalModal
          target={glTarget}
          accounts={accounts}
          reportingCurrency={accountingConfig?.reportingCurrency || "USD"}
          precision={accountingConfig?.precision ?? 2}
          defaultFxSource={accountingConfig?.fxRateSource || "RBZ official daily interbank mid-rate"}
          onClose={() => setGlTarget(null)}
          onCreated={() => {
            setGlBanner(
              `Balanced draft GL journal prepared for ${glTarget.docNo}. Complete separate approval & execution to post to the Trial Balance, Balance Sheet, and Cash Flow.`,
            );
            setGlTarget(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
