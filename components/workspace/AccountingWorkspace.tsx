"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Printer,
  Download,
  FileSpreadsheet,
  Mail,
  MessageCircle,
  Sparkles,
  ArrowRightLeft,
  ArrowUpRight,
  AlertTriangle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { DocumentBrand } from "@/lib/documents/brand";
import {
  buildShareText,
  downloadCsv,
  downloadExcel,
  openPrintableDocument,
  shareViaEmail,
  shareViaWhatsApp,
} from "@/lib/documents/export";
import {
  fmtMoney,
  formatFxBadge,
  formatSubClassLabel,
  roundHalfUp,
  translateAmount,
  type AccountClass,
  type JournalRow,
} from "@/lib/accounting/engine";
import ModuleHeading from "./ModuleHeading";

type Row = Record<string, any>;
type Props = {
  role: string;
  config: Row;
  accounts: Row[];
  journals: Row[];
  lines: Row[];
  periods: Row[];
  review: Row | null;
  events: Row[];
  brand?: DocumentBrand;
};

const ALL_CLASSES: { key: AccountClass; label: string }[] = [
  { key: "asset", label: "Assets" },
  { key: "liability", label: "Liabilities" },
  { key: "equity", label: "Equity" },
  { key: "revenue", label: "Revenue" },
  { key: "expense", label: "Expenses" },
];

const labels: Record<string, string> = {
  accounting_basis: "Accounting basis",
  basis_rationale: "Reason for basis",
  reporting_currency: "Reporting currency",
  transaction_currencies: "Supported transaction currencies (comma-separated ISO codes)",
  currency_precision: "Decimal places",
  rounding_rule: "Rounding rules",
  fx_rate_source: "Exchange-rate source",
  fx_date_policy: "Rate date used",
  exchange_difference_treatment: "Exchange-difference treatment",
  customer_deposit_policy: "When amounts remain customer advances",
  deposit_earning_rule: "When advances become earned revenue",
  tax_status: "Tax registration / resolution",
  tax_jurisdiction: "Tax jurisdiction",
  tax_registration_reference: "Tax registration reference (if registered)",
  tax_rate: "Tax rate % (if registered)",
  tax_treatment: "Tax treatment / unresolved question",
  preparer_role: "Who prepares",
  approver_role: "Who approves",
  executor_role: "Who executes",
  period_close_policy: "When periods close",
  correction_authority: "Who may authorise corrections",
};

const configText = (c: Row) => ({
  ...c,
  transaction_currencies: Array.isArray(c.transaction_currencies)
    ? c.transaction_currencies.join(", ")
    : "",
});

function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={`governance-field ${wide ? "governance-field-wide" : ""}`}>
      {label}
      {children}
    </label>
  );
}

function Text({
  value,
  onChange,
  placeholder = "",
  type = "text",
}: {
  value: any;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <input
      type={type}
      value={value ?? ""}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Area({
  value,
  onChange,
  placeholder = "",
}: {
  value: any;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <textarea
      value={value ?? ""}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      rows={3}
    />
  );
}

export default function AccountingWorkspace({
  role,
  config,
  accounts,
  journals,
  lines,
  periods,
  review,
  events,
  brand,
}: Props) {
  const stamp = new Date().toISOString().slice(0, 10);
  const repCur = String(config.reporting_currency || "USD").toUpperCase();
  const prec = Number(config.currency_precision ?? 2);
  const supportedCurrencies: string[] = useMemo(() => {
    const raw = Array.isArray(config.transaction_currencies)
      ? config.transaction_currencies.map((c: string) => String(c).trim().toUpperCase()).filter(Boolean)
      : [];
    const set = new Set<string>([repCur, ...raw]);
    return Array.from(set);
  }, [config.transaction_currencies, repCur]);

  const defaultFxSource = String(config.fx_rate_source || "RBZ official daily interbank mid-rate")
    .split(".")[0]
    .trim();

  const owner = role === "owner";
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [tab, setTab] = useState(owner ? "configuration" : "journals");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [cfg, setCfg] = useState<Row>(configText(config));
  const [account, setAccount] = useState<Row | null>(null);
  const [classFilter, setClassFilter] = useState<string>("all");

  const [journal, setJournal] = useState({
    entry_date: stamp,
    narration: "",
    currency: repCur,
    fx_rate_quote: "tx_per_reporting" as "tx_per_reporting" | "reporting_per_tx",
    exchange_rate: "",
    fx_rate_source: defaultFxSource,
    fx_rate_date: stamp,
    fx_rate_reference: "",
    rounding_account_id: "",
    lines: [
      { account_id: "", debit: "", credit: "", memo: "" },
      { account_id: "", debit: "", credit: "", memo: "" },
    ],
  });

  const [evidence, setEvidence] = useState<Row>(
    review || {
      review_type: "internal_founder",
      reviewer_name: "",
      qualification: "",
      relationship_to_partnership: "",
      scope_reviewed: "",
      reviewed_on: "",
      conclusions: "",
      supporting_document_reference: "",
    },
  );
  const [periodMonth, setPeriodMonth] = useState(stamp.slice(0, 7));
  const [periodNote, setPeriodNote] = useState("");

  const activeReviewed = useMemo(
    () =>
      accounts
        .filter((a) => a.is_active && a.is_reviewed)
        .sort((a, b) =>
          String(a.account_code).localeCompare(String(b.account_code), undefined, { numeric: true }),
        ),
    [accounts],
  );

  const roundingCandidates = useMemo(
    () =>
      activeReviewed.filter(
        (a) =>
          String(a.account_name || "").toLowerCase().includes("rounding") ||
          String(a.account_name || "").toLowerCase().includes("exchange") ||
          a.classification === "expense",
      ),
    [activeReviewed],
  );

  const defaultRoundingAccount = useMemo(
    () =>
      activeReviewed.find((a) =>
        String(a.account_name || "").toLowerCase().includes("rounding"),
      ) || null,
    [activeReviewed],
  );

  // Class coverage strip
  const classCoverage = useMemo(
    () =>
      ALL_CLASSES.map((cls) => {
        const total = accounts.filter((a) => a.classification === cls.key).length;
        const active = activeReviewed.filter((a) => a.classification === cls.key).length;
        return { ...cls, total, active };
      }),
    [accounts, activeReviewed],
  );
  const missingClasses = classCoverage.filter((c) => c.active === 0);

  // Multi-currency live preview math
  const txCur = (journal.currency || repCur).toUpperCase();
  const isFxJournal = txCur !== repCur;
  const parsedRate = Number(journal.exchange_rate);
  const validFxRate = !isFxJournal || (Number.isFinite(parsedRate) && parsedRate > 0);

  const linePreviews = useMemo(() => {
    return journal.lines.map((l) => {
      const txDr = Number(l.debit || 0);
      const txCr = Number(l.credit || 0);
      const safeDr = Number.isFinite(txDr) && txDr > 0 ? txDr : 0;
      const safeCr = Number.isFinite(txCr) && txCr > 0 ? txCr : 0;
      const repDr =
        safeDr > 0 && validFxRate
          ? translateAmount(safeDr, txCur, repCur, isFxJournal ? parsedRate : 1, journal.fx_rate_quote, prec)
          : 0;
      const repCr =
        safeCr > 0 && validFxRate
          ? translateAmount(safeCr, txCur, repCur, isFxJournal ? parsedRate : 1, journal.fx_rate_quote, prec)
          : 0;
      return { txDr: safeDr, txCr: safeCr, repDr, repCr };
    });
  }, [journal.lines, validFxRate, txCur, repCur, isFxJournal, parsedRate, journal.fx_rate_quote, prec]);

  const sumTxDr = roundHalfUp(linePreviews.reduce((s, x) => s + x.txDr, 0), prec);
  const sumTxCr = roundHalfUp(linePreviews.reduce((s, x) => s + x.txCr, 0), prec);
  const sumRepDr = roundHalfUp(linePreviews.reduce((s, x) => s + x.repDr, 0), prec);
  const sumRepCr = roundHalfUp(linePreviews.reduce((s, x) => s + x.repCr, 0), prec);
  const txBalanced = sumTxDr > 0 && Math.abs(sumTxDr - sumTxCr) === 0;
  const repRoundingDiff = roundHalfUp(sumRepDr - sumRepCr, prec);

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  // --- Exports ---
  const exportAccounts = (kind: "pdf" | "csv" | "excel") => {
    const headers = ["Code", "Account", "Class", "Sub-Class (Current / Non-Current)", "Intended Use", "Review", "Active"];
    const rows = accounts.map((a) => [
      a.account_code || "",
      a.account_name || "",
      a.classification || "",
      formatSubClassLabel({
        classification: a.classification || "asset",
        account_name: a.account_name || "",
        account_code: a.account_code || "",
        sub_classification: a.sub_classification || null,
      }),
      a.intended_use || "",
      a.is_reviewed ? "Reviewed" : "Pending",
      a.is_active ? "Active" : "Inactive",
    ]);
    if (kind === "csv") downloadCsv(`asp-chart-of-accounts-${stamp}`, headers, rows);
    else if (kind === "excel")
      downloadExcel(
        `asp-chart-of-accounts-${stamp}`,
        "Chart of Accounts",
        headers,
        rows,
        brand,
        "Reviewed and pending general ledger accounts",
      );
    else
      openPrintableDocument({
        filename: `asp-chart-of-accounts-${stamp}`,
        badge: "CHART OF ACCOUNTS",
        title: "Partnership Chart of Accounts",
        documentNo: `COA-${stamp}`,
        brand,
        tables: [{ caption: `Accounts (${accounts.length})`, headers, rows }],
      });
  };

  const printJournalVoucher = (j: Row) => {
    const jLines = lines.filter((l) => l.journal_id === j.id);
    const jRep = String(j.reporting_currency || repCur).toUpperCase();
    const jFx = String(j.currency || jRep).toUpperCase() !== jRep;
    const fxBadge = formatFxBadge(j as JournalRow, jRep);
    const totDr = jLines.reduce((s, l) => s + Number(l.debit || 0), 0);
    const totCr = jLines.reduce((s, l) => s + Number(l.credit || 0), 0);
    const totTxDr = jLines.reduce((s, l) => s + Number(l.tx_debit || 0), 0);
    const totTxCr = jLines.reduce((s, l) => s + Number(l.tx_credit || 0), 0);

    const headers = jFx
      ? ["Account", "Memo", `Dr (${j.currency})`, `Cr (${j.currency})`, `Dr (${jRep})`, `Cr (${jRep})`]
      : ["Account", "Memo", `Debit (${jRep})`, `Credit (${jRep})`];
    const rows = jLines.map((l) => {
      const a = accountMap.get(l.account_id);
      const acctLabel = a ? `${a.account_code} · ${a.account_name}` : "Unknown account";
      if (jFx) {
        return [
          acctLabel,
          l.memo || "",
          fmtMoney(Number(l.tx_debit || 0), prec),
          fmtMoney(Number(l.tx_credit || 0), prec),
          fmtMoney(Number(l.debit || 0), prec),
          fmtMoney(Number(l.credit || 0), prec),
        ];
      }
      return [
        acctLabel,
        l.memo || "",
        fmtMoney(Number(l.debit || 0), prec),
        fmtMoney(Number(l.credit || 0), prec),
      ];
    });
    const totalsRow = jFx
      ? ["", "TOTAL", fmtMoney(totTxDr, prec), fmtMoney(totTxCr, prec), fmtMoney(totDr, prec), fmtMoney(totCr, prec)]
      : ["", "TOTAL", fmtMoney(totDr, prec), fmtMoney(totCr, prec)];

    const meta = [
      { label: "Journal No.", value: j.journal_no },
      { label: "Entry Date", value: j.entry_date },
      { label: "Transaction Currency", value: j.currency || jRep },
      { label: "Reporting Currency", value: jRep },
      { label: "Status", value: String(j.status || "").toUpperCase() },
      ...(fxBadge
        ? [
            { label: "IAS 21 Spot FX Rate", value: fxBadge },
            { label: "FX Rate Source", value: j.fx_rate_source || "—" },
            { label: "FX Rate Date / Ref", value: `${j.fx_rate_date || j.entry_date}${j.fx_rate_reference ? ` · ${j.fx_rate_reference}` : ""}` },
          ]
        : []),
      ...(j.source_entity
        ? [{ label: "Source Sub-Ledger", value: `${j.source_entity} (${String(j.source_record_id || "").slice(0, 8)})` }]
        : []),
    ];

    openPrintableDocument({
      filename: `asp-journal-${j.journal_no}`,
      badge: jFx ? "MULTI-CURRENCY JOURNAL VOUCHER" : "JOURNAL VOUCHER",
      title: `Accounting Journal ${j.journal_no}`,
      subtitle: j.narration || "Double-entry accounting journal voucher",
      documentNo: j.journal_no,
      status: j.status,
      isDraft: j.status !== "posted",
      brand,
      meta,
      tables: [
        {
          caption: "Journal Lines",
          headers,
          numericColumns: jFx ? [2, 3, 4, 5] : [2, 3],
          rows,
          totalsRow,
        },
      ],
      signatures: [
        { label: "Prepared By", value: j.prepared_by ? `User ${String(j.prepared_by).slice(0, 8)}` : "—" },
        { label: "Approved By", value: j.approved_by ? `User ${String(j.approved_by).slice(0, 8)}` : "Pending" },
        { label: "Executed By", value: j.executed_by ? `User ${String(j.executed_by).slice(0, 8)}` : "Pending" },
      ],
    });
  };

  const shareJournal = (j: Row, ch: "email" | "whatsapp") => {
    const jLines = lines.filter((l) => l.journal_id === j.id);
    const jRep = String(j.reporting_currency || repCur).toUpperCase();
    const totDr = jLines.reduce((s, l) => s + Number(l.debit || 0), 0);
    const fxBadge = formatFxBadge(j as JournalRow, jRep);
    const shareLines: [string, string][] = [
      ["Date", j.entry_date],
      ["Status", String(j.status).toUpperCase()],
      ["Transaction Currency", j.currency || jRep],
      ...(fxBadge ? ([["FX Rate", `${fxBadge} (${j.fx_rate_source || "spot"})`]] as [string, string][]) : []),
      ["Total Debit/Credit", `${jRep} ${fmtMoney(totDr, prec)}`],
      ["Narration", j.narration || "—"],
    ];
    const text = buildShareText({
      brand,
      docLabel: "Accounting Journal Voucher",
      documentNo: j.journal_no,
      lines: shareLines,
    });
    if (ch === "email")
      shareViaEmail(`${brand?.name || "ACADEMIC SUPPORT PLATFORM"} — Journal ${j.journal_no}`, text);
    else shareViaWhatsApp(text);
  };

  const exportJournals = (kind: "pdf" | "csv" | "excel") => {
    const headers = [
      "Journal No.",
      "Entry Date",
      "Status",
      "Tx Currency",
      "FX Rate",
      "FX Source",
      "Source Doc",
      "Narration",
      `Total (${repCur})`,
    ];
    const rows = journals.map((j) => {
      const jDr = lines
        .filter((l) => l.journal_id === j.id)
        .reduce((s, l) => s + Number(l.debit || 0), 0);
      return [
        j.journal_no,
        j.entry_date,
        j.status,
        j.currency,
        formatFxBadge(j as JournalRow, repCur) || "1.00 (base)",
        j.fx_rate_source || "—",
        j.source_entity || "manual",
        j.narration,
        fmtMoney(jDr, prec),
      ];
    });
    if (kind === "csv") downloadCsv(`asp-journals-${stamp}`, headers, rows);
    else if (kind === "excel")
      downloadExcel(
        `asp-journals-${stamp}`,
        "Accounting Journals",
        headers,
        rows,
        brand,
        "Draft, approved, posted, and cancelled multi-currency journals",
      );
    else
      openPrintableDocument({
        filename: `asp-journals-${stamp}`,
        badge: "JOURNAL REGISTER",
        title: "Accounting Journals Register",
        documentNo: `JRN-${stamp}`,
        brand,
        tables: [{ caption: `Journals (${journals.length})`, headers, rows, numericColumns: [8] }],
      });
  };

  const exportPeriods = (kind: "pdf" | "csv" | "excel") => {
    const headers = ["Period", "Status", "Changed By", "Note"];
    const rows = periods.map((p) => [
      p.period_start,
      p.is_closed ? "Closed" : "Open",
      p.changed_by?.slice(0, 8) || "",
      p.close_note || "",
    ]);
    if (kind === "csv") downloadCsv(`asp-accounting-periods-${stamp}`, headers, rows);
    else if (kind === "excel")
      downloadExcel(
        `asp-accounting-periods-${stamp}`,
        "Accounting Periods",
        headers,
        rows,
        brand,
        "Month-end open/closed status",
      );
    else
      openPrintableDocument({
        filename: `asp-accounting-periods-${stamp}`,
        badge: "PERIOD CLOSURE LOG",
        title: "Accounting Periods Status",
        documentNo: `PRD-${stamp}`,
        brand,
        tables: [{ caption: `Periods (${periods.length})`, headers, rows }],
      });
  };

  const exportAudit = (kind: "pdf" | "csv" | "excel") => {
    const headers = ["Timestamp", "Event", "Entity", "Entity ID", "Actor ID"];
    const rows = events.map((e) => [
      e.created_at,
      e.event_type,
      e.entity_type,
      e.entity_id || "",
      e.actor_id || "system",
    ]);
    if (kind === "csv") downloadCsv(`asp-accounting-audit-${stamp}`, headers, rows);
    else if (kind === "excel")
      downloadExcel(
        `asp-accounting-audit-${stamp}`,
        "Accounting Audit Evidence",
        headers,
        rows,
        brand,
        "Immutable accounting control events",
      );
    else
      openPrintableDocument({
        filename: `asp-accounting-audit-${stamp}`,
        badge: "ACCOUNTING AUDIT LOG",
        title: "Accounting Audit Evidence",
        documentNo: `AUD-${stamp}`,
        brand,
        tables: [{ caption: `Events (${events.length})`, headers, rows }],
      });
  };

  // --- RPC helpers ---
  function resultText(error: any) {
    return error?.message || "The database rejected this action. Check the migration and your role.";
  }

  async function call(name: string, args: Row, success: string) {
    setBusy(true);
    setMessage("");
    setIsError(false);
    const { data, error } = await db.rpc(name, args);
    setBusy(false);
    if (error) {
      setMessage(resultText(error));
      setIsError(true);
      return { ok: false, data: null };
    }
    setMessage(success);
    setIsError(false);
    router.refresh();
    return { ok: true, data };
  }

  const updateCfg = (key: string, value: any) => setCfg((x: Row) => ({ ...x, [key]: value }));

  async function saveConfig(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      ...cfg,
      transaction_currencies: String(cfg.transaction_currencies || "")
        .split(",")
        .map((x: string) => x.trim().toUpperCase())
        .filter(Boolean),
      currency_precision:
        cfg.currency_precision == null || cfg.currency_precision === ""
          ? null
          : Number(cfg.currency_precision),
      tax_rate: cfg.tax_rate == null || cfg.tax_rate === "" ? null : Number(cfg.tax_rate),
    };
    await call(
      "save_accounting_configuration",
      { p_values: body },
      "Accounting and approval configuration saved. No accounting opinion is implied.",
    );
  }

  async function saveAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      id: account?.id || null,
      account_code: f.get("account_code"),
      account_name: f.get("account_name"),
      classification: f.get("classification"),
      sub_classification: f.get("sub_classification") || null,
      intended_use: f.get("intended_use"),
      review_note: f.get("review_note"),
      is_reviewed: f.get("is_reviewed") === "on",
      is_active: f.get("is_active") === "on",
    };
    const res = await call(
      "save_accounting_account",
      { p_values: values },
      "Account saved. Only reviewed and active accounts can be selected for journal preparation.",
    );
    if (res.ok) setAccount(null);
  }

  async function quickActivateAccount(a: Row) {
    await call(
      "save_accounting_account",
      {
        p_values: {
          id: a.id,
          account_code: a.account_code,
          account_name: a.account_name,
          classification: a.classification,
          sub_classification: a.sub_classification || null,
          intended_use: a.intended_use,
          review_note: a.review_note || `Reviewed and activated by owner on ${stamp}`,
          is_reviewed: true,
          is_active: true,
        },
      },
      `Account ${a.account_code} · ${a.account_name} marked Reviewed & Active.`,
    );
  }

  async function seedStarterAccounts() {
    setBusy(true);
    setMessage("");
    setIsError(false);
    const { data, error } = await db.rpc("seed_missing_partnership_accounts");
    setBusy(false);
    if (error) {
      setMessage(resultText(error));
      setIsError(true);
      return;
    }
    const inserted = Number(data || 0);
    setMessage(
      inserted > 0
        ? `Added ${inserted} Zimbabwe partnership starter account(s) (Liabilities, Partner Capital/Current/Drawings, Revenue, Expenses, and FX/Rounding 6230). Your existing accounts were left untouched. Review and activate any accounts you wish to post to.`
        : "All starter partnership account codes are already present on your Chart of Accounts.",
    );
    setIsError(false);
    router.refresh();
  }

  async function saveReview(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const p = {
      review_type: f.get("review_type"),
      reviewer_name: f.get("reviewer_name"),
      qualification: f.get("qualification"),
      relationship_to_partnership: f.get("relationship_to_partnership"),
      scope_reviewed: f.get("scope_reviewed"),
      reviewed_on: f.get("reviewed_on"),
      conclusions: f.get("conclusions"),
      supporting_document_reference: f.get("supporting_document_reference"),
    };
    await call(
      "save_accounting_professional_review",
      { p_values: p },
      "Review evidence saved. The app does not independently verify qualifications or evidence.",
    );
  }

  function changeLine(i: number, key: string, value: string) {
    setJournal((j) => ({
      ...j,
      lines: j.lines.map((l, n) => {
        if (n !== i) return l;
        // Clear opposing debit/credit side when entering a positive amount
        if (key === "debit" && Number(value) > 0) return { ...l, debit: value, credit: "" };
        if (key === "credit" && Number(value) > 0) return { ...l, credit: value, debit: "" };
        return { ...l, [key]: value };
      }),
    }));
  }

  async function prepareJournal(e: React.FormEvent) {
    e.preventDefault();
    const entry: Record<string, any> = {
      entry_date: journal.entry_date,
      narration: journal.narration,
      currency: txCur,
      lines: journal.lines.map((l) => ({
        account_id: l.account_id,
        debit: l.debit || "0",
        credit: l.credit || "0",
        memo: l.memo || "",
      })),
    };
    if (isFxJournal) {
      entry.exchange_rate = journal.exchange_rate;
      entry.fx_rate_quote = journal.fx_rate_quote;
      entry.fx_rate_source = journal.fx_rate_source;
      entry.fx_rate_date = journal.fx_rate_date || journal.entry_date;
      if (journal.fx_rate_reference.trim()) {
        entry.fx_rate_reference = journal.fx_rate_reference.trim();
      }
      const roundId = journal.rounding_account_id || defaultRoundingAccount?.id || "";
      if (roundId) entry.rounding_account_id = roundId;
    }
    const res = await call(
      "prepare_accounting_journal",
      { p_entry: entry },
      isFxJournal
        ? `Multi-currency ${txCur} journal translated to ${repCur} (IAS 21) and saved atomically as a draft. It will post only after separate approval and execution.`
        : "Balanced journal saved atomically as a draft. It is not posted until separately approved and executed.",
    );
    if (res.ok) {
      setJournal((j) => ({
        ...j,
        narration: "",
        fx_rate_reference: "",
        lines: [
          { account_id: "", debit: "", credit: "", memo: "" },
          { account_id: "", debit: "", credit: "", memo: "" },
        ],
      }));
    }
  }

  // Dynamic Readiness Banner
  const ready = !!config.posting_enabled;
  const missingGates: string[] = [];
  if (!config.accounting_basis) missingGates.push("accounting basis");
  if (!config.reporting_currency) missingGates.push("reporting currency");
  if (config.currency_precision === null || config.currency_precision === undefined)
    missingGates.push("decimal places");
  if (String(config.rounding_rule || "").trim().length < 10)
    missingGates.push("rounding rule (min 10 chars)");
  if (
    !config.tax_status ||
    config.tax_status === "unresolved" ||
    String(config.tax_jurisdiction || "").trim().length < 2 ||
    String(config.tax_treatment || "").trim().length < 10
  )
    missingGates.push("tax resolution & treatment");
  if (
    String(config.fx_rate_source || "").trim().length < 5 ||
    String(config.fx_date_policy || "").trim().length < 5 ||
    String(config.exchange_difference_treatment || "").trim().length < 10
  )
    missingGates.push("foreign-exchange policy");
  const reviewMissingFields = owner
    ? (
        [
          "reviewer_name",
          "qualification",
          "relationship_to_partnership",
          "scope_reviewed",
          "reviewed_on",
          "conclusions",
          "supporting_document_reference",
        ] as const
      ).filter((k) => !String(review?.[k] || "").trim())
    : [];
  if (owner && reviewMissingFields.length > 0)
    missingGates.push(
      `professional-review evidence (${reviewMissingFields.length} field${reviewMissingFields.length === 1 ? "" : "s"} remaining)`,
    );
  if (activeReviewed.length < 2) missingGates.push("at least 2 reviewed & active accounts");
  if (!ready) missingGates.push("Enable journal posting toggle");
  const allGatesReady = missingGates.length === 0;
  const reviewNote = owner
    ? ` · ${review?.review_type === "independent_external" ? "independent external review" : "internal founder review"} evidence on file`
    : "";

  const visibleAccounts =
    classFilter === "all"
      ? accounts
      : accounts.filter((a) => a.classification === classFilter);

  return (
    <>
      <div className="page-heading">
        <ModuleHeading
          section="ACCOUNTING · OWNER CONTROL CENTRE"
          title="Decisions first. Multi-currency posting with full audit."
          description="Configure approved partnership decisions, maintain the 5-class Chart of Accounts, record review evidence, and prepare, approve & execute balanced USD or ZWG (IAS 21 spot-translated) journals."
        />
        <div className="heading-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link className="exec-button ghost" href="/finance/ledger">
            Trial Balance &amp; GL <ArrowUpRight size={13} />
          </Link>
          <Link className="exec-button ghost" href="/finance/balance-sheet">
            Balance Sheet <ArrowUpRight size={13} />
          </Link>
          <Link className="exec-button ghost" href="/finance/reconciliation">
            Reconciliation <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>

      {allGatesReady ? (
        <div
          className="governance-success"
          style={{ display: "flex", gap: 11, alignItems: "flex-start", margin: "18px 0" }}
        >
          <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Accounting controls active &amp; multi-currency journal posting enabled.</strong>{" "}
            Active setup: <strong>{String(config.accounting_basis).toUpperCase()}</strong> basis ·
            reporting currency <strong>{repCur}</strong> · supported transaction currencies{" "}
            <strong>{supportedCurrencies.join(", ")}</strong> (IAS 21 spot translation with
            half-up rounding) · <strong>{activeReviewed.length}</strong> reviewed active accounts
            {reviewNote}.
            {missingClasses.length > 0 && (
              <div style={{ marginTop: 5, fontSize: 11, color: "#d9c08e" }}>
                <strong>Next recommended step:</strong> Add or activate accounts for{" "}
                <strong>{missingClasses.map((m) => m.label).join(", ")}</strong> so you can post
                full double-entry journals across all 5 statement classes.{" "}
                <button
                  type="button"
                  style={{
                    background: "none",
                    border: 0,
                    color: "#9dd8c6",
                    textDecoration: "underline",
                    cursor: "pointer",
                    padding: 0,
                    font: "inherit",
                  }}
                  onClick={() => setTab("accounts")}
                >
                  Open Chart of accounts →
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="info-note">
          <ShieldCheck size={18} style={{ flexShrink: 0 }} />
          <span>
            <strong>Accounting posting checklist incomplete.</strong> Still required before journals
            can execute: <strong>{missingGates.join(" · ")}</strong>. Foreign-currency journals (e.g.
            ZWG) translate to <strong>{config.reporting_currency || "your reporting currency"}</strong>{" "}
            at your recorded spot rate.
          </span>
        </div>
      )}

      {/* Control tabs */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div
          className="panel-body"
          style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}
        >
          {[
            ["configuration", "Accounting & approvals"],
            ["accounts", `Chart of accounts (${accounts.length})`],
            ["professional", "Professional-review evidence"],
            ["journals", `Journal posting (${journals.length})`],
            ["periods", "Period closure"],
            ["audit", "Audit evidence"],
          ]
            .filter(([id]) => owner || !["configuration", "professional"].includes(id))
            .map(([id, title]) => (
              <button
                key={id}
                type="button"
                className={`table-tab ${tab === id ? "selected" : ""}`}
                onClick={() => {
                  setTab(id);
                  setMessage("");
                }}
              >
                {title}
              </button>
            ))}
        </div>
      </div>

      {message && (
        <p role={isError ? "alert" : "status"} className={isError ? "error-note" : "governance-success"}>
          {message}
        </p>
      )}

      {/* ===================== TAB 1: CONFIGURATION ===================== */}
      {tab === "configuration" && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Accounting &amp; approval configuration</h2>
              <p>
                Enter actual, reviewed choices. Unknown items must remain blank/unresolved. Saving
                settings alone does not enable posting.
              </p>
            </div>
            <span className={`badge ${ready ? "blue" : "amber"}`}>
              {ready ? "Posting enabled" : "Posting disabled"}
            </span>
          </div>
          <form className="panel-body" onSubmit={saveConfig}>
            {!owner && (
              <p className="quiet-note">
                Read-only for your finance role. An active owner controls these decisions.
              </p>
            )}
            <fieldset disabled={!owner} style={{ border: 0, padding: 0, margin: 0 }}>
              <div className="governance-form-grid">
                <Field label={labels.accounting_basis}>
                  <select
                    value={cfg.accounting_basis || ""}
                    onChange={(e) => updateCfg("accounting_basis", e.target.value)}
                  >
                    <option value="">Unresolved</option>
                    <option value="cash">Cash</option>
                    <option value="accrual">Accrual</option>
                  </select>
                </Field>
                <Field label={labels.basis_rationale}>
                  <Area
                    value={cfg.basis_rationale}
                    onChange={(v) => updateCfg("basis_rationale", v)}
                    placeholder="Reason recorded by accountant"
                  />
                </Field>
                <Field label={labels.reporting_currency}>
                  <Text
                    value={cfg.reporting_currency}
                    onChange={(v) => updateCfg("reporting_currency", v.toUpperCase())}
                    placeholder="e.g. USD"
                  />
                </Field>
                <Field label={labels.transaction_currencies}>
                  <Text
                    value={cfg.transaction_currencies}
                    onChange={(v) => updateCfg("transaction_currencies", v)}
                    placeholder="USD, ZWG"
                  />
                </Field>
                <Field label={labels.currency_precision}>
                  <Text
                    type="number"
                    value={cfg.currency_precision}
                    onChange={(v) => updateCfg("currency_precision", v)}
                    placeholder="Unresolved"
                  />
                </Field>
                <Field label={labels.rounding_rule}>
                  <Area value={cfg.rounding_rule} onChange={(v) => updateCfg("rounding_rule", v)} />
                </Field>
                <Field label={labels.fx_rate_source}>
                  <Area value={cfg.fx_rate_source} onChange={(v) => updateCfg("fx_rate_source", v)} />
                </Field>
                <Field label={labels.fx_date_policy}>
                  <Area value={cfg.fx_date_policy} onChange={(v) => updateCfg("fx_date_policy", v)} />
                </Field>
                <Field label={labels.exchange_difference_treatment}>
                  <Area
                    value={cfg.exchange_difference_treatment}
                    onChange={(v) => updateCfg("exchange_difference_treatment", v)}
                  />
                </Field>
                <Field label={labels.customer_deposit_policy}>
                  <Area
                    value={cfg.customer_deposit_policy}
                    onChange={(v) => updateCfg("customer_deposit_policy", v)}
                  />
                </Field>
                <Field label={labels.deposit_earning_rule}>
                  <Area
                    value={cfg.deposit_earning_rule}
                    onChange={(v) => updateCfg("deposit_earning_rule", v)}
                  />
                </Field>
                <Field label={labels.tax_status}>
                  <select
                    value={cfg.tax_status || "unresolved"}
                    onChange={(e) => updateCfg("tax_status", e.target.value)}
                  >
                    <option value="unresolved">Unresolved question</option>
                    <option value="registered">Registered</option>
                    <option value="not_registered">Not registered (document basis)</option>
                  </select>
                </Field>
                <Field label={labels.tax_jurisdiction}>
                  <Text value={cfg.tax_jurisdiction} onChange={(v) => updateCfg("tax_jurisdiction", v)} />
                </Field>
                {cfg.tax_status === "registered" && (
                  <>
                    <Field label={labels.tax_registration_reference}>
                      <Text
                        value={cfg.tax_registration_reference}
                        onChange={(v) => updateCfg("tax_registration_reference", v)}
                      />
                    </Field>
                    <Field label={labels.tax_rate}>
                      <Text type="number" value={cfg.tax_rate} onChange={(v) => updateCfg("tax_rate", v)} />
                    </Field>
                  </>
                )}
                <Field label={labels.tax_treatment}>
                  <Area
                    value={cfg.tax_treatment}
                    onChange={(v) => updateCfg("tax_treatment", v)}
                    placeholder="Enter applicable rates/treatment or document the accountant's unresolved question"
                  />
                </Field>
                {(["preparer_role", "approver_role", "executor_role"] as const).map((k) => (
                  <Field key={k} label={labels[k]}>
                    <select value={cfg[k] || ""} onChange={(e) => updateCfg(k, e.target.value)}>
                      <option value="finance">Finance role</option>
                      <option value="owner">Owner role</option>
                    </select>
                  </Field>
                ))}
                <Field label="Require approver distinct from preparer">
                  <select
                    value={String(cfg.require_distinct_approver !== false)}
                    onChange={(e) => updateCfg("require_distinct_approver", e.target.value === "true")}
                  >
                    <option value="true">Yes</option>
                    <option value="false">No (only if specifically authorised)</option>
                  </select>
                </Field>
                <Field label="Require executor distinct from preparer and approver">
                  <select
                    value={String(cfg.require_distinct_executor !== false)}
                    onChange={(e) => updateCfg("require_distinct_executor", e.target.value === "true")}
                  >
                    <option value="true">Yes</option>
                    <option value="false">No (only if specifically authorised)</option>
                  </select>
                </Field>
                <Field label={labels.period_close_policy}>
                  <Area
                    value={cfg.period_close_policy}
                    onChange={(v) => updateCfg("period_close_policy", v)}
                  />
                </Field>
                <Field label={labels.correction_authority}>
                  <Area
                    value={cfg.correction_authority}
                    onChange={(v) => updateCfg("correction_authority", v)}
                  />
                </Field>
                <Field label="Enable journal posting">
                  <select
                    value={String(!!cfg.posting_enabled)}
                    onChange={(e) => updateCfg("posting_enabled", e.target.value === "true")}
                  >
                    <option value="false">Disabled</option>
                    <option value="true">Enable only after all decisions and accounts are reviewed</option>
                  </select>
                </Field>
              </div>
            </fieldset>
            <div className="governance-save-row">
              <span>Unresolved tax or required controls block posting at the database layer.</span>
              <button className="exec-button primary" disabled={busy || !owner}>
                <Save size={14} /> Save decisions
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ===================== TAB 2: CHART OF ACCOUNTS ===================== */}
      {tab === "accounts" && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Chart of accounts</h2>
              <p>
                Connected live to Invoices, Receipts, Expenses, Journals, Trial Balance, Balance
                Sheet, and Cash Flow. Only <em>Reviewed &amp; Active</em> accounts can be posted to.
              </p>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" className="exec-button ghost" onClick={() => exportAccounts("pdf")}>
                <Printer size={13} /> PDF
              </button>
              <button type="button" className="exec-button ghost" onClick={() => exportAccounts("csv")}>
                <Download size={13} /> CSV
              </button>
              <button type="button" className="exec-button ghost" onClick={() => exportAccounts("excel")}>
                <FileSpreadsheet size={13} /> Excel
              </button>
              {owner && (
                <>
                  <button
                    type="button"
                    className="exec-button ghost"
                    disabled={busy}
                    onClick={() => void seedStarterAccounts()}
                    title="Safely inserts missing Zimbabwe partnership Liabilities, Equity, Revenue, Expenses & Rounding (6230) as unreviewed drafts without modifying any existing accounts."
                  >
                    <Sparkles size={13} /> Load starter partnership accounts
                  </button>
                  <button type="button" className="exec-button primary" onClick={() => setAccount({})}>
                    <Plus size={14} /> Add account
                  </button>
                </>
              )}
            </div>
          </div>

          {/* 5-Class Coverage Strip */}
          <div
            className="panel-body"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: 10,
              borderBottom: "1px solid var(--stroke)",
            }}
          >
            <button
              type="button"
              onClick={() => setClassFilter("all")}
              style={{
                textAlign: "left",
                padding: "10px 12px",
                borderRadius: 6,
                border: `1px solid ${classFilter === "all" ? "var(--gold)" : "var(--stroke)"}`,
                background: classFilter === "all" ? "#1c2633" : "#0e151f",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              <div style={{ fontSize: 10, opacity: 0.75, textTransform: "uppercase" }}>All Classes</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>
                {activeReviewed.length} / {accounts.length}
              </div>
              <div style={{ fontSize: 10, opacity: 0.7 }}>Active &amp; reviewed</div>
            </button>
            {classCoverage.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setClassFilter(c.key)}
                style={{
                  textAlign: "left",
                  padding: "10px 12px",
                  borderRadius: 6,
                  border: `1px solid ${classFilter === c.key ? "var(--gold)" : c.active === 0 ? "#8a6a30" : "var(--stroke)"}`,
                  background: classFilter === c.key ? "#1c2633" : "#0e151f",
                  color: "inherit",
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, textTransform: "uppercase", opacity: 0.8 }}>
                  <span>{c.label}</span>
                  <span style={{ color: c.active > 0 ? "#9dd8c6" : "#e3c07b" }}>
                    {c.active > 0 ? "Ready" : "Missing"}
                  </span>
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>
                  {c.active} / {c.total}
                </div>
                <div style={{ fontSize: 10, opacity: 0.7 }}>
                  {c.total > c.active ? `${c.total - c.active} pending review` : "active for posting"}
                </div>
              </button>
            ))}
          </div>

          <div className="table-overflow">
            <table className="exec-table">
              <thead>
                <tr>
                  <th>CODE</th>
                  <th>ACCOUNT</th>
                  <th>CLASS</th>
                  <th>SUB-CLASS</th>
                  <th>INTENDED USE</th>
                  <th>REVIEW</th>
                  <th>ACTIVE</th>
                  {owner && <th>ACTION</th>}
                </tr>
              </thead>
              <tbody>
                {visibleAccounts.map((a) => {
                  const subLabel = formatSubClassLabel({
                    classification: a.classification || "asset",
                    account_name: a.account_name || "",
                    account_code: a.account_code || "",
                    sub_classification: a.sub_classification || null,
                  });
                  return (
                  <tr key={a.id}>
                    <td className="table-id">{a.account_code}</td>
                    <td><strong>{a.account_name}</strong></td>
                    <td><span className="badge neutral">{a.classification}</span></td>
                    <td>
                      <span className={`badge ${subLabel === "Non-Current" ? "amber" : subLabel === "Current" ? "blue" : "neutral"}`}>
                        {subLabel}
                      </span>
                    </td>
                    <td style={{ whiteSpace: "normal", minWidth: 200 }}>{a.intended_use}</td>
                    <td>
                      <span className={`badge ${a.is_reviewed ? "" : "amber"}`}>
                        {a.is_reviewed ? "Reviewed" : "Pending"}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${a.is_active ? "blue" : "neutral"}`}>
                        {a.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    {owner && (
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {(!a.is_reviewed || !a.is_active) && (
                            <button
                              type="button"
                              className="exec-button primary"
                              style={{ padding: "4px 8px", fontSize: 10 }}
                              disabled={busy}
                              onClick={() => void quickActivateAccount(a)}
                            >
                              <Check size={11} /> Approve &amp; Activate
                            </button>
                          )}
                          <button
                            type="button"
                            className="exec-button ghost"
                            style={{ padding: "4px 8px", fontSize: 10 }}
                            onClick={() => setAccount(a)}
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                  );
                })}
                {!visibleAccounts.length && (
                  <tr>
                    <td colSpan={owner ? 8 : 7}>
                      <div className="empty-state">
                        <h3>
                          {classFilter === "all"
                            ? "No accounts yet"
                            : `No ${classFilter} accounts yet`}
                        </h3>
                        <p>
                          {owner
                            ? 'Click "Load starter partnership accounts" above to add reviewed templates for Liabilities, Partner Equity, Revenue, Expenses & FX Rounding (6230), or click "Add account".'
                            : "Ask an active owner to add and activate accounts for this classification."}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "accounts" && owner && account && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={account.id ? "Edit account" : "Add account"}
          className="workspace-modal-backdrop"
          onClick={() => {
            if (!busy) setAccount(null);
          }}
        >
          <form
            className="panel workspace-modal-card"
            onSubmit={saveAccount}
            onClick={(e) => e.stopPropagation()}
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
            <div className="modal-header-sticky">
              <div>
                <p className="eyebrow" style={{ marginBottom: 4 }}>CHART OF ACCOUNTS</p>
                <h2>{account.id ? "Edit account" : "Add account"}</h2>
              </div>
              <button
                type="button"
                className="exec-button ghost"
                disabled={busy}
                onClick={() => setAccount(null)}
              >
                Close
              </button>
            </div>
            <div className="modal-scroll-body">
              <div className="governance-form-grid">
                <Field label="Account code">
                  <Text
                    value={account.account_code}
                    onChange={(v) => setAccount({ ...account, account_code: v })}
                  />
                  <input type="hidden" name="account_code" value={account.account_code || ""} />
                </Field>
                <Field label="Account name">
                  <Text
                    value={account.account_name}
                    onChange={(v) => setAccount({ ...account, account_name: v })}
                  />
                  <input type="hidden" name="account_name" value={account.account_name || ""} />
                </Field>
                <Field label="Classification">
                  <select
                    name="classification"
                    value={account.classification || "asset"}
                    onChange={(e) => {
                      const nextCls = e.target.value;
                      const defaultSub =
                        nextCls === "asset" || nextCls === "liability"
                          ? "current"
                          : nextCls === "equity"
                            ? "retained_earnings"
                            : nextCls === "revenue"
                              ? "operating_revenue"
                              : "operating_expense";
                      setAccount({ ...account, classification: nextCls, sub_classification: defaultSub });
                    }}
                  >
                    {["asset", "liability", "equity", "revenue", "expense"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Sub-classification (IAS 1)">
                  <select
                    name="sub_classification"
                    value={account.sub_classification || ""}
                    onChange={(e) => setAccount({ ...account, sub_classification: e.target.value })}
                  >
                    <option value="">Auto-detect</option>
                    {(account.classification || "asset") === "asset" && (
                      <>
                        <option value="current">Current Asset (≤ 12 months)</option>
                        <option value="non_current">Non-Current Asset (&gt; 12 months / Fixed)</option>
                      </>
                    )}
                    {account.classification === "liability" && (
                      <>
                        <option value="current">Current Liability (due ≤ 12 months)</option>
                        <option value="non_current">Non-Current Liability (due &gt; 12 months)</option>
                      </>
                    )}
                    {account.classification === "equity" && (
                      <>
                        <option value="partner_capital">Partner / Owner Capital</option>
                        <option value="partner_current">Partner Current Account</option>
                        <option value="partner_drawings">Partner Drawings (Contra-Equity)</option>
                        <option value="retained_earnings">Retained Earnings</option>
                        <option value="other_reserve">Reserve / OCI (FX / Revaluation)</option>
                      </>
                    )}
                    {account.classification === "revenue" && (
                      <>
                        <option value="operating_revenue">Operating Revenue</option>
                        <option value="other_income">Other Income / FX Gains</option>
                        <option value="contra_revenue">Contra-Revenue (Discounts / Waivers)</option>
                      </>
                    )}
                    {account.classification === "expense" && (
                      <>
                        <option value="direct_cost">Direct Cost of Delivery</option>
                        <option value="payroll_expense">Payroll &amp; Staff Expense</option>
                        <option value="operating_expense">Operating &amp; Admin Expense</option>
                        <option value="depreciation">Depreciation &amp; Amortisation</option>
                        <option value="finance_fx_cost">Finance, Bank, IMTT &amp; FX Cost</option>
                      </>
                    )}
                  </select>
                </Field>
                <Field label="Intended use" wide>
                  <Area
                    value={account.intended_use}
                    onChange={(v) => setAccount({ ...account, intended_use: v })}
                  />
                  <input type="hidden" name="intended_use" value={account.intended_use || ""} />
                </Field>
                <Field label="Review note" wide>
                  <Area
                    value={account.review_note}
                    onChange={(v) => setAccount({ ...account, review_note: v })}
                  />
                  <input type="hidden" name="review_note" value={account.review_note || ""} />
                </Field>
                <label className="governance-field">
                  <span>Reviewed by appropriate reviewer</span>
                  <span className="management-check">
                    <input
                      type="checkbox"
                      name="is_reviewed"
                      checked={!!account.is_reviewed}
                      onChange={(e) => setAccount({ ...account, is_reviewed: e.target.checked })}
                    />{" "}
                    Reviewed
                  </span>
                </label>
                <label className="governance-field">
                  <span>Active for posting</span>
                  <span className="management-check">
                    <input
                      type="checkbox"
                      name="is_active"
                      checked={!!account.is_active}
                      onChange={(e) => setAccount({ ...account, is_active: e.target.checked })}
                    />{" "}
                    Active
                  </span>
                </label>
              </div>
            </div>
            <div className="modal-footer-sticky">
              <div className="modal-footer-row">
                <button
                  type="button"
                  className="exec-button ghost"
                  disabled={busy}
                  onClick={() => setAccount(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="exec-button primary" disabled={busy}>
                  <Save size={14} /> {busy ? "Saving…" : "Save account"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ===================== TAB 3: PROFESSIONAL REVIEW ===================== */}
      {tab === "professional" && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Professional-review evidence</h2>
              <p>
                Choose internal founder review or genuinely independent external review. This app
                does not verify qualifications or supporting documents.
              </p>
            </div>
          </div>
          <form className="panel-body" onSubmit={saveReview}>
            <div className="governance-form-grid">
              <Field label="Review type">
                <select
                  name="review_type"
                  value={evidence.review_type}
                  onChange={(e) => setEvidence({ ...evidence, review_type: e.target.value })}
                >
                  <option value="internal_founder">Internal accounting review by a founder</option>
                  <option value="independent_external">Independent external review</option>
                </select>
              </Field>
              <Field label="Actual reviewer name">
                <Text
                  value={evidence.reviewer_name}
                  onChange={(v) => setEvidence({ ...evidence, reviewer_name: v })}
                />
                <input type="hidden" name="reviewer_name" value={evidence.reviewer_name || ""} />
              </Field>
              <Field label="Qualification">
                <Text
                  value={evidence.qualification}
                  onChange={(v) => setEvidence({ ...evidence, qualification: v })}
                />
                <input type="hidden" name="qualification" value={evidence.qualification || ""} />
                <small>Do not claim a qualification you do not hold.</small>
              </Field>
              <Field label="Relationship to partnership">
                <Text
                  value={evidence.relationship_to_partnership}
                  onChange={(v) => setEvidence({ ...evidence, relationship_to_partnership: v })}
                />
                <input
                  type="hidden"
                  name="relationship_to_partnership"
                  value={evidence.relationship_to_partnership || ""}
                />
              </Field>
              <Field label="Exact scope reviewed">
                <Area
                  value={evidence.scope_reviewed}
                  onChange={(v) => setEvidence({ ...evidence, scope_reviewed: v })}
                />
                <input type="hidden" name="scope_reviewed" value={evidence.scope_reviewed || ""} />
              </Field>
              <Field label="Review date">
                <Text
                  type="date"
                  value={evidence.reviewed_on}
                  onChange={(v) => setEvidence({ ...evidence, reviewed_on: v })}
                />
                <input type="hidden" name="reviewed_on" value={evidence.reviewed_on || ""} />
              </Field>
              <Field label="Conclusions">
                <Area
                  value={evidence.conclusions}
                  onChange={(v) => setEvidence({ ...evidence, conclusions: v })}
                />
                <input type="hidden" name="conclusions" value={evidence.conclusions || ""} />
              </Field>
              <Field label="Supporting document reference">
                <Text
                  value={evidence.supporting_document_reference}
                  onChange={(v) =>
                    setEvidence({ ...evidence, supporting_document_reference: v })
                  }
                />
                <input
                  type="hidden"
                  name="supporting_document_reference"
                  value={evidence.supporting_document_reference || ""}
                />
              </Field>
            </div>
            <p className="quiet-note">
              Internal founder review remains explicitly internal; it is not described as an
              independent external review.
            </p>
            <button className="exec-button primary" disabled={busy}>
              <Save size={14} /> Save review evidence
            </button>
          </form>
        </section>
      )}

      {/* ===================== TAB 4: MULTI-CURRENCY JOURNAL POSTING ===================== */}
      {tab === "journals" && (
        <>
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Prepare a multi-currency journal</h2>
                <p>
                  Enter amounts in <strong>{repCur}</strong> or any approved foreign currency (e.g.{" "}
                  <strong>ZWG</strong>) with an RBZ spot exchange rate. PostgreSQL atomically stores
                  both the original currency and half-up translated <strong>{repCur}</strong>{" "}
                  amounts, enforcing exact double-entry balance in both currencies.
                </p>
              </div>
              <span className={`badge ${ready ? "blue" : "amber"}`}>
                {ready ? "IAS 21 FX active" : "Posting not configured"}
              </span>
            </div>
            {!activeReviewed.length && (
              <div className="panel-body" style={{ paddingBottom: 0 }}>
                <p className="quiet-note">
                  No active, reviewed accounts are available yet. An active <strong>owner</strong>{" "}
                  must add and mark accounts as both <em>Reviewed</em> and <em>Active</em> under{" "}
                  <strong>Chart of accounts</strong> before journal lines can be saved.
                </p>
              </div>
            )}
            <form className="panel-body" onSubmit={prepareJournal}>
              <div className="governance-form-grid">
                <Field label="Journal date *">
                  <Text
                    type="date"
                    value={journal.entry_date}
                    onChange={(v) =>
                      setJournal((j) => ({
                        ...j,
                        entry_date: v,
                        fx_rate_date: j.fx_rate_date === j.entry_date ? v : j.fx_rate_date,
                      }))
                    }
                  />
                </Field>
                <Field label="Transaction currency *">
                  <select
                    value={txCur}
                    onChange={(e) =>
                      setJournal((j) => ({ ...j, currency: e.target.value.toUpperCase() }))
                    }
                  >
                    {supportedCurrencies.map((c) => (
                      <option key={c} value={c}>
                        {c} {c === repCur ? "(Reporting / base currency)" : "(Foreign currency · IAS 21 FX)"}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Narration *" wide>
                  <Text
                    value={journal.narration}
                    onChange={(v) => setJournal({ ...journal, narration: v })}
                    placeholder="e.g. Verified student fee receipt in ZWG translated at RBZ mid-rate"
                  />
                </Field>
              </div>

              {/* IAS 21 FX Rate Panel when transaction currency differs from reporting currency */}
              {isFxJournal && (
                <div
                  style={{
                    margin: "12px 0 16px",
                    padding: 14,
                    borderRadius: 8,
                    border: "1px solid #3c6b5e",
                    background: "#0f201d",
                    display: "grid",
                    gap: 12,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#9dd8c6" }}>
                    <ArrowRightLeft size={15} />
                    <strong>
                      IAS 21 Spot FX Translation ({txCur} → {repCur})
                    </strong>
                    <span style={{ opacity: 0.8 }}>
                      · Enter line amounts below in <strong>{txCur}</strong>; {repCur} equivalents calculate automatically.
                    </span>
                  </div>
                  <div className="governance-form-grid">
                    <Field label="Rate quote direction *">
                      <select
                        value={journal.fx_rate_quote}
                        onChange={(e) =>
                          setJournal((j) => ({
                            ...j,
                            fx_rate_quote: e.target.value as "tx_per_reporting" | "reporting_per_tx",
                          }))
                        }
                      >
                        <option value="tx_per_reporting">
                          1 {repCur} = X {txCur} (e.g. 26.50 {txCur}/{repCur})
                        </option>
                        <option value="reporting_per_tx">
                          1 {txCur} = X {repCur} (e.g. 0.0377 {repCur}/{txCur})
                        </option>
                      </select>
                    </Field>
                    <Field label={`Spot exchange rate (${journal.fx_rate_quote === "tx_per_reporting" ? `${txCur} per 1 ${repCur}` : `${repCur} per 1 ${txCur}`}) *`}>
                      <input
                        type="number"
                        step="any"
                        min="0.00000001"
                        required
                        value={journal.exchange_rate}
                        onChange={(e) =>
                          setJournal((j) => ({ ...j, exchange_rate: e.target.value }))
                        }
                        placeholder={journal.fx_rate_quote === "tx_per_reporting" ? "e.g. 26.5000" : "e.g. 0.0377"}
                      />
                    </Field>
                    <Field label="Rate source (audit trail) *">
                      <Text
                        value={journal.fx_rate_source}
                        onChange={(v) => setJournal((j) => ({ ...j, fx_rate_source: v }))}
                        placeholder="RBZ official daily interbank mid-rate"
                      />
                    </Field>
                    <Field label="Rate publication date *">
                      <Text
                        type="date"
                        value={journal.fx_rate_date}
                        onChange={(v) => setJournal((j) => ({ ...j, fx_rate_date: v }))}
                      />
                    </Field>
                    <Field label="Rate reference / bulletin # (optional)">
                      <Text
                        value={journal.fx_rate_reference}
                        onChange={(v) => setJournal((j) => ({ ...j, fx_rate_reference: v }))}
                        placeholder="e.g. RBZ-2026-12-05"
                      />
                    </Field>
                    <Field label="FX rounding account (auto if multi-line cents differ)">
                      <select
                        value={journal.rounding_account_id || defaultRoundingAccount?.id || ""}
                        onChange={(e) =>
                          setJournal((j) => ({ ...j, rounding_account_id: e.target.value }))
                        }
                      >
                        <option value="">Auto-detect &quot;%Rounding%&quot; account</option>
                        {roundingCandidates.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.account_code} · {a.account_name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </div>
              )}

              <div className="table-overflow">
                <table className="exec-table">
                  <thead>
                    <tr>
                      <th>ACCOUNT</th>
                      <th>DEBIT ({txCur})</th>
                      <th>CREDIT ({txCur})</th>
                      {isFxJournal && <th>TRANSLATED ({repCur})</th>}
                      <th>LINE MEMO</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {journal.lines.map((l, i) => {
                      const prev = linePreviews[i];
                      return (
                        <tr key={i}>
                          <td>
                            <select
                              value={l.account_id}
                              onChange={(e) => changeLine(i, "account_id", e.target.value)}
                            >
                              <option value="">Select reviewed account…</option>
                              {ALL_CLASSES.map((cls) => {
                                const group = activeReviewed.filter(
                                  (a) => a.classification === cls.key,
                                );
                                if (!group.length) return null;
                                return (
                                  <optgroup key={cls.key} label={cls.label.toUpperCase()}>
                                    {group.map((a) => (
                                      <option key={a.id} value={a.id}>
                                        {a.account_code} · {a.account_name}
                                      </option>
                                    ))}
                                  </optgroup>
                                );
                              })}
                            </select>
                          </td>
                          <td>
                            <input
                              aria-label={`Line ${i + 1} debit`}
                              type="number"
                              min="0"
                              step="any"
                              value={l.debit}
                              placeholder="0.00"
                              onChange={(e) => changeLine(i, "debit", e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              aria-label={`Line ${i + 1} credit`}
                              type="number"
                              min="0"
                              step="any"
                              value={l.credit}
                              placeholder="0.00"
                              onChange={(e) => changeLine(i, "credit", e.target.value)}
                            />
                          </td>
                          {isFxJournal && (
                            <td style={{ fontSize: 11, color: "#9dd8c6" }}>
                              {!validFxRate ? (
                                <span style={{ opacity: 0.6 }}>Enter rate</span>
                              ) : prev.repDr > 0 ? (
                                <>Dr {fmtMoney(prev.repDr, prec)}</>
                              ) : prev.repCr > 0 ? (
                                <>Cr {fmtMoney(prev.repCr, prec)}</>
                              ) : (
                                "—"
                              )}
                            </td>
                          )}
                          <td>
                            <input
                              aria-label={`Line ${i + 1} memo`}
                              value={l.memo}
                              placeholder="Optional reference"
                              onChange={(e) => changeLine(i, "memo", e.target.value)}
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              aria-label="Remove journal line"
                              className="exec-button ghost"
                              disabled={journal.lines.length <= 2}
                              onClick={() =>
                                setJournal({
                                  ...journal,
                                  lines: journal.lines.filter((_, n) => n !== i),
                                })
                              }
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: "#111923", fontWeight: 700 }}>
                      <td>
                        TOTALS{" "}
                        <span
                          className={`badge ${txBalanced ? "" : "amber"}`}
                          style={{ marginLeft: 6 }}
                        >
                          {txBalanced
                            ? `${txCur} Balanced`
                            : `Diff ${fmtMoney(sumTxDr - sumTxCr, prec)} ${txCur}`}
                        </span>
                      </td>
                      <td>{fmtMoney(sumTxDr, prec)}</td>
                      <td>{fmtMoney(sumTxCr, prec)}</td>
                      {isFxJournal && (
                        <td style={{ fontSize: 11 }}>
                          Dr {fmtMoney(sumRepDr, prec)} / Cr {fmtMoney(sumRepCr, prec)}
                        </td>
                      )}
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>

              {isFxJournal && txBalanced && validFxRate && Math.abs(repRoundingDiff) > 0 && (
                <div className="info-note" style={{ marginTop: 12, marginBottom: 4 }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  <span>
                    <strong>Minor FX rounding detected:</strong> Half-up line translation differs by{" "}
                    <strong>
                      {repCur} {fmtMoney(Math.abs(repRoundingDiff), prec)}
                    </strong>
                    . PostgreSQL will automatically add a balancing{" "}
                    {repRoundingDiff > 0 ? "credit" : "debit"} line of{" "}
                    {fmtMoney(Math.abs(repRoundingDiff), prec)} {repCur} to your selected FX
                    rounding account (e.g. <code>6230 · Rounding Adjustments</code>) so both{" "}
                    {txCur} and {repCur} totals balance strictly to 0.00.
                  </span>
                </div>
              )}

              <div className="governance-save-row">
                <button
                  type="button"
                  className="exec-button ghost"
                  onClick={() =>
                    setJournal({
                      ...journal,
                      lines: [
                        ...journal.lines,
                        { account_id: "", debit: "", credit: "", memo: "" },
                      ],
                    })
                  }
                >
                  <Plus size={13} /> Add line
                </button>
                <button className="exec-button primary" disabled={busy}>
                  <Save size={14} />{" "}
                  {isFxJournal
                    ? `Save ${txCur} → ${repCur} draft journal`
                    : "Save complete draft"}
                </button>
              </div>
              <p className="quiet-note">
                Segregation of duties applies at the database layer: preparer, approver, and
                executor are authenticated separately according to your saved approval rules.
              </p>
            </form>
          </section>

          <section className="panel" style={{ marginTop: 18 }}>
            <div className="panel-header">
              <div>
                <h2>Journal approval &amp; execution queue</h2>
                <p>
                  Preparer, approver and executor are separate database-authenticated actions
                  according to the saved configuration.
                </p>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="exec-button ghost"
                  onClick={() => exportJournals("pdf")}
                >
                  <Printer size={13} /> PDF
                </button>
                <button
                  type="button"
                  className="exec-button ghost"
                  onClick={() => exportJournals("csv")}
                >
                  <Download size={13} /> CSV
                </button>
                <button
                  type="button"
                  className="exec-button ghost"
                  onClick={() => exportJournals("excel")}
                >
                  <FileSpreadsheet size={13} /> Excel
                </button>
              </div>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 12 }}>
              {journals.map((j) => {
                const jLines = lines.filter((l) => l.journal_id === j.id);
                const jRep = String(j.reporting_currency || repCur).toUpperCase();
                const jFx = String(j.currency || jRep).toUpperCase() !== jRep;
                const fxBadge = formatFxBadge(j as JournalRow, jRep);
                return (
                  <article key={j.id} className="governance-signoff">
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 8,
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <strong>
                          {j.journal_no} · {String(j.status).toUpperCase()}
                        </strong>
                        <span className={`badge ${jFx ? "blue" : "neutral"}`}>
                          {jFx ? `${j.currency} → ${jRep}` : jRep}
                        </span>
                        {fxBadge && (
                          <span className="badge neutral" title={j.fx_rate_source || ""}>
                            <ArrowRightLeft size={10} /> {fxBadge}
                          </span>
                        )}
                        {j.source_entity && (
                          <span className="badge blue">From {j.source_entity}</span>
                        )}
                        {j.reversal_of && <span className="badge amber">Reversal</span>}
                      </div>
                      <small>
                        {j.entry_date} · prepared by {j.prepared_by?.slice(0, 8)}
                        {j.fx_rate_source ? ` · ${j.fx_rate_source}` : ""}
                      </small>
                    </div>
                    <p>{j.narration}</p>
                    <div className="table-overflow">
                      <table className="exec-table">
                        <thead>
                          <tr>
                            <th>ACCOUNT</th>
                            <th>MEMO</th>
                            {jFx && <th>DR ({j.currency})</th>}
                            {jFx && <th>CR ({j.currency})</th>}
                            <th>DR ({jRep})</th>
                            <th>CR ({jRep})</th>
                          </tr>
                        </thead>
                        <tbody>
                          {jLines.map((l) => {
                            const a = accountMap.get(l.account_id);
                            return (
                              <tr key={l.id}>
                                <td>
                                  {a ? `${a.account_code} · ${a.account_name}` : "Unknown account"}
                                </td>
                                <td><small>{l.memo || "—"}</small></td>
                                {jFx && (
                                  <td>
                                    {Number(l.tx_debit || 0) > 0
                                      ? fmtMoney(Number(l.tx_debit), prec)
                                      : "—"}
                                  </td>
                                )}
                                {jFx && (
                                  <td>
                                    {Number(l.tx_credit || 0) > 0
                                      ? fmtMoney(Number(l.tx_credit), prec)
                                      : "—"}
                                  </td>
                                )}
                                <td>
                                  {Number(l.debit || 0) > 0 ? fmtMoney(Number(l.debit), prec) : "—"}
                                </td>
                                <td>
                                  {Number(l.credit || 0) > 0
                                    ? fmtMoney(Number(l.credit), prec)
                                    : "—"}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="governance-gates">
                      <span className="badge neutral">
                        Approver: {j.approved_by?.slice(0, 8) || "pending"}
                      </span>
                      <span className="badge neutral">
                        Executor: {j.executed_by?.slice(0, 8) || "pending"}
                      </span>
                      <button
                        type="button"
                        className="exec-button ghost"
                        onClick={() => printJournalVoucher(j)}
                      >
                        <Printer size={12} /> Voucher PDF
                      </button>
                      <button
                        type="button"
                        className="exec-button ghost"
                        onClick={() => shareJournal(j, "email")}
                      >
                        <Mail size={12} /> Email
                      </button>
                      <button
                        type="button"
                        className="exec-button ghost"
                        onClick={() => shareJournal(j, "whatsapp")}
                      >
                        <MessageCircle size={12} /> WhatsApp
                      </button>
                      {j.status === "draft" &&
                        (owner || role === config.approver_role ? (
                          <button
                            disabled={busy}
                            className="exec-button ghost"
                            onClick={() =>
                              void call(
                                "approve_accounting_journal",
                                { p_journal_id: j.id },
                                "Journal approved by your authenticated account.",
                              )
                            }
                          >
                            Approve
                          </button>
                        ) : (
                          <span className="badge amber">
                            Awaiting {config.approver_role || "owner"} approval
                          </span>
                        ))}
                      {j.status === "approved" &&
                        (owner || role === config.executor_role ? (
                          <button
                            disabled={busy}
                            className="exec-button primary"
                            onClick={() =>
                              void call(
                                "execute_accounting_journal",
                                { p_journal_id: j.id },
                                "Journal posted and immutable. Trial Balance, Balance Sheet, and Cash Flow updated.",
                              )
                            }
                          >
                            <Check size={13} /> Execute and post
                          </button>
                        ) : (
                          <span className="badge amber">
                            Awaiting {config.executor_role || "owner"} execution
                          </span>
                        ))}
                      {owner && ["draft", "approved"].includes(j.status) && (
                        <button
                          disabled={busy}
                          className="exec-button ghost"
                          onClick={async () => {
                            const reason = window.prompt(
                              "Reason for cancelling this unposted journal (at least 10 characters):",
                            );
                            if (reason)
                              await call(
                                "cancel_accounting_journal",
                                { p_journal_id: j.id, p_reason: reason },
                                "Unposted journal cancelled and audited.",
                              );
                          }}
                        >
                          Cancel unposted
                        </button>
                      )}
                      {owner &&
                        j.status === "posted" &&
                        !journals.some((x) => x.reversal_of === j.id) && (
                          <button
                            disabled={busy}
                            className="exec-button ghost"
                            onClick={async () => {
                              const reason = window.prompt(
                                "Reason for this correction reversal (at least 10 characters):",
                              );
                              if (reason)
                                await call(
                                  "prepare_accounting_reversal",
                                  {
                                    p_journal_id: j.id,
                                    p_reversal_date: stamp,
                                    p_reason: reason,
                                  },
                                  "A linked reversal draft (with symmetric FX amounts) was created. It still requires separate approval and execution.",
                                );
                            }}
                          >
                            Prepare reversal
                          </button>
                        )}
                    </div>
                  </article>
                );
              })}
              {!journals.length && <p className="empty-state">No journals have been prepared.</p>}
            </div>
          </section>
        </>
      )}

      {/* ===================== TAB 5: PERIOD CLOSURE ===================== */}
      {tab === "periods" && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Period closure</h2>
              <p>
                Only an active owner can close or reopen a period. The database rejects approval and
                execution into a closed month.
              </p>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" className="exec-button ghost" onClick={() => exportPeriods("pdf")}>
                <Printer size={13} /> PDF
              </button>
              <button type="button" className="exec-button ghost" onClick={() => exportPeriods("csv")}>
                <Download size={13} /> CSV
              </button>
              <button type="button" className="exec-button ghost" onClick={() => exportPeriods("excel")}>
                <FileSpreadsheet size={13} /> Excel
              </button>
            </div>
          </div>
          <div className="panel-body">
            <div className="governance-form-grid">
              <Field label="Accounting month">
                <Text type="month" value={periodMonth} onChange={setPeriodMonth} />
              </Field>
              <Field label="Closure / correction note">
                <Text value={periodNote} onChange={setPeriodNote} />
              </Field>
            </div>
            <div className="governance-save-row">
              <button
                disabled={busy || !owner}
                className="exec-button primary"
                onClick={() =>
                  void call(
                    "set_accounting_period",
                    { p_period_start: `${periodMonth}-01`, p_close: true, p_note: periodNote },
                    "Period closed. Corrections require the authorised process.",
                  )
                }
              >
                Close period
              </button>
              <button
                disabled={busy || !owner}
                className="exec-button ghost"
                onClick={() =>
                  void call(
                    "set_accounting_period",
                    { p_period_start: `${periodMonth}-01`, p_close: false, p_note: periodNote },
                    "Period reopened by an owner.",
                  )
                }
              >
                Reopen period
              </button>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr>
                    <th>PERIOD</th>
                    <th>STATUS</th>
                    <th>CHANGED BY</th>
                    <th>NOTE</th>
                  </tr>
                </thead>
                <tbody>
                  {periods.map((p) => (
                    <tr key={p.period_start}>
                      <td>{p.period_start}</td>
                      <td>{p.is_closed ? "Closed" : "Open"}</td>
                      <td>{p.changed_by?.slice(0, 8)}</td>
                      <td>{p.close_note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ===================== TAB 6: AUDIT EVIDENCE ===================== */}
      {tab === "audit" && (
        <section className="panel">
          <div className="panel-header">
            <h2>Accounting audit evidence</h2>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" className="exec-button ghost" onClick={() => exportAudit("pdf")}>
                <Printer size={13} /> PDF
              </button>
              <button type="button" className="exec-button ghost" onClick={() => exportAudit("csv")}>
                <Download size={13} /> CSV
              </button>
              <button type="button" className="exec-button ghost" onClick={() => exportAudit("excel")}>
                <FileSpreadsheet size={13} /> Excel
              </button>
            </div>
          </div>
          <div className="panel-body">
            {events.map((e) => (
              <article className="governance-signoff" key={e.id}>
                <div>
                  <strong>
                    {e.event_type} · {e.entity_type} {e.entity_id}
                  </strong>
                  <small>{new Date(e.created_at).toLocaleString()}</small>
                </div>
                <p>Actor: {e.actor_id || "system"}</p>
                {(e.before_data || e.after_data) && (
                  <details>
                    <summary>View before/after record</summary>
                    <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                      {JSON.stringify({ before: e.before_data, after: e.after_data }, null, 2)}
                    </pre>
                  </details>
                )}
              </article>
            ))}
            {!events.length && (
              <p className="quiet-note">No accounting changes have been recorded yet.</p>
            )}
          </div>
        </section>
      )}
    </>
  );
}
