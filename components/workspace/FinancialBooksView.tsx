"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Printer,
  Download,
  FileSpreadsheet,
  Mail,
  MessageCircle,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  ArrowRightLeft,
  ArrowUpRight,
  Calendar,
  BookOpenCheck,
  Check,
  Save,
  Loader2,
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
  computeAccountingBooks,
  fmtMoney,
  isCashLikeAccount,
  translateAmount,
  type AccountRow,
  type JournalLineRow,
  type JournalRow,
} from "@/lib/accounting/engine";
import ModuleHeading from "./ModuleHeading";
import SubledgerJournalModal, { type SubledgerTarget } from "./SubledgerJournalModal";

export type BookViewKind = "ledger" | "balance-sheet" | "cash-flow" | "reconciliation";

type Props = {
  view: BookViewKind;
  role: string;
  isOwner: boolean;
  canReadAccounting: boolean;
  brand: DocumentBrand;
  config: Record<string, any>;
  accounts: AccountRow[];
  journals: JournalRow[];
  lines: JournalLineRow[];
  periods: { period_start: string; is_closed: boolean }[];
  review: Record<string, any> | null;
  reconciliations: Record<string, any>[];
  invoices: Record<string, any>[];
  receipts: Record<string, any>[];
  expenses: Record<string, any>[];
  error?: string | null;
};

export default function FinancialBooksView({
  view,
  isOwner,
  canReadAccounting,
  brand,
  config,
  accounts,
  journals,
  lines,
  periods,
  review,
  reconciliations,
  invoices,
  receipts,
  expenses,
  error,
}: Props) {
  const router = useRouter();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [modalTarget, setModalTarget] = useState<SubledgerTarget | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");

  // Reconciliation form state
  const cashAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.is_active && a.is_reviewed && isCashLikeAccount(a))
        .sort((a, b) => a.account_code.localeCompare(b.account_code, undefined, { numeric: true })),
    [accounts],
  );
  const [recAcctId, setRecAcctId] = useState("");
  const [recDate, setRecDate] = useState(new Date().toISOString().slice(0, 10));
  const [recCur, setRecCur] = useState(String(config.reporting_currency || "USD").toUpperCase());
  const [recStmtBal, setRecStmtBal] = useState("");
  const [recFxRate, setRecFxRate] = useState("");
  const [recFxQuote, setRecFxQuote] = useState<"tx_per_reporting" | "reporting_per_tx">(
    "tx_per_reporting",
  );
  const [recFxSource, setRecFxSource] = useState("RBZ official closing interbank mid-rate");
  const [recOutDep, setRecOutDep] = useState("0");
  const [recOutPay, setRecOutPay] = useState("0");
  const [recNote, setRecNote] = useState("");
  const [busy, setBusy] = useState(false);

  const books = useMemo(
    () =>
      computeAccountingBooks({
        config,
        accounts,
        journals,
        lines,
        review,
        periods,
        invoices,
        receipts,
        expenses,
        fromDate,
        toDate,
        ownerView: isOwner,
      }),
    [config, accounts, journals, lines, review, periods, invoices, receipts, expenses, fromDate, toDate, isOwner],
  );

  const cur = books.reportingCurrency;
  const prec = books.precision;
  const stamp = new Date().toISOString().slice(0, 10);
  const periodLabel = fromDate || toDate ? `${fromDate || "Inception"} to ${toDate || "Today"}` : "All posted dates";
  const asOfLabel = toDate ? `As at ${toDate}` : `As at ${stamp} (all posted entries)`;
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const journalMap = useMemo(() => new Map(journals.map((j) => [j.id, j])), [journals]);

  // Live preview of reconciliation variance before saving (hooks stay above early return)
  const selectedRecLedgerBal = useMemo(() => {
    if (!recAcctId || !canReadAccounting) return 0;
    const tbRow = computeAccountingBooks({
      config,
      accounts,
      journals,
      lines,
      toDate: recDate,
    }).trialBalance.find((x) => x.id === recAcctId);
    return tbRow ? tbRow.normalBalance : 0;
  }, [recAcctId, canReadAccounting, recDate, config, accounts, journals, lines]);

  // Unposted eligible sub-ledger rows for 1-click GL journal preparation
  const unpostedSubledgerRows = useMemo(() => {
    if (!canReadAccounting) return [] as SubledgerTarget[];
    const out: SubledgerTarget[] = [];
    for (const inv of invoices) {
      if (!["sent", "paid", "overdue"].includes(String(inv.status || ""))) continue;
      const j = inv.journal_id ? journalMap.get(inv.journal_id) : undefined;
      if (j && j.status !== "cancelled") continue;
      out.push({
        entity: "invoice",
        id: inv.id,
        docNo: inv.invoice_no,
        amount: Number(inv.amount || 0),
        currency: String(inv.currency || cur).toUpperCase(),
        defaultDate: inv.due_date || inv.created_at || stamp,
        debitAccountId: inv.debit_account_id,
        creditAccountId: inv.credit_account_id,
        description: `Invoice ${inv.invoice_no} (${inv.status})`,
      });
    }
    for (const r of receipts) {
      if (String(r.status || "") !== "verified") continue;
      const j = r.journal_id ? journalMap.get(r.journal_id) : undefined;
      if (j && j.status !== "cancelled") continue;
      out.push({
        entity: "receipt",
        id: r.id,
        docNo: r.receipt_no,
        amount: Number(r.amount || 0),
        currency: String(r.currency || cur).toUpperCase(),
        defaultDate: r.payment_date || r.created_at || stamp,
        debitAccountId: r.debit_account_id,
        creditAccountId: r.credit_account_id,
        description: `Verified receipt ${r.receipt_no}${r.method ? ` via ${r.method}` : ""}${r.transaction_reference ? ` (Ref: ${r.transaction_reference})` : ""}`,
      });
    }
    for (const ex of expenses) {
      if (!["approved", "paid"].includes(String(ex.status || ""))) continue;
      const j = ex.journal_id ? journalMap.get(ex.journal_id) : undefined;
      if (j && j.status !== "cancelled") continue;
      out.push({
        entity: "expense",
        id: ex.id,
        docNo: ex.expense_no,
        amount: Number(ex.amount || 0),
        currency: String(ex.currency || cur).toUpperCase(),
        defaultDate: ex.expense_date || ex.created_at || stamp,
        debitAccountId: ex.debit_account_id,
        creditAccountId: ex.credit_account_id,
        description: `Expense ${ex.expense_no} — ${ex.category || ex.description || ""}`.trim(),
      });
    }
    return out;
  }, [canReadAccounting, invoices, receipts, expenses, journalMap, cur, stamp]);

  if (!canReadAccounting) {
    return (
      <>
        <ModuleHeading
          section="FINANCE · GENERAL LEDGER"
          title="Owner or finance role required."
          description="Only active owner and finance accounts may view accounting books enforced by database RLS."
        />
        <div className="error-note" role="alert">
          Ask an active owner to grant you the <code>finance</code> or <code>owner</code> role if
          you require access to these books.
        </div>
      </>
    );
  }

  const headings: Record<BookViewKind, { kicker: string; title: string; desc: string }> = {
    ledger: {
      kicker: "GENERAL LEDGER & TRIAL BALANCE",
      title: "Every balanced debit and credit, tied to source.",
      desc: "Derived exclusively from approved, executed (posted) journals in your reporting currency with full IAS 21 FX audit trails.",
    },
    "balance-sheet": {
      kicker: "STATEMENT OF FINANCIAL POSITION",
      title: "Assets equal Liabilities plus Equity.",
      desc: "Live Balance Sheet and Income Statement tie-in computed strictly from posted General Ledger entries under IFRS for SMEs presentation.",
    },
    "cash-flow": {
      kicker: "STATEMENT OF CASH FLOWS (IAS 7)",
      title: "Follow every dollar across bank and mobile wallets.",
      desc: "Direct cash-movement classification across Operating, Investing, and Financing activities, reconciled directly to Balance Sheet cash & bank balances.",
    },
    reconciliation: {
      kicker: "RECONCILIATION & SUB-LEDGER TIE-OUT",
      title: "Match external statements and clear unposted documents.",
      desc: "Reconcile POSB, EcoCash, InnBucks, OneMoney, and Petty Cash against posted GL balances, and prepare linked balanced journals from invoices, receipts, and expenses.",
    },
  };

  // --- Export Helpers ---
  function exportTrialBalance(kind: "pdf" | "csv" | "excel" | "email" | "whatsapp") {
    const headers = [
      "Code",
      "Account",
      "Class",
      `Total Dr (${cur})`,
      `Total Cr (${cur})`,
      `Net Dr (${cur})`,
      `Net Cr (${cur})`,
    ];
    const rows = books.trialBalance.map((r) => [
      r.code,
      r.name,
      r.classification,
      Number(r.debit.toFixed(prec)),
      Number(r.credit.toFixed(prec)),
      Number(r.netDebit.toFixed(prec)),
      Number(r.netCredit.toFixed(prec)),
    ]);
    const totals = [
      "",
      "TOTALS",
      books.tbBalanced ? "BALANCED" : "VARIANCE",
      fmtMoney(books.tbTotalDebit, prec),
      fmtMoney(books.tbTotalCredit, prec),
      fmtMoney(books.tbNetDebit, prec),
      fmtMoney(books.tbNetCredit, prec),
    ];
    const base = `asp-trial-balance-${stamp}`;
    if (kind === "csv") downloadCsv(base, headers, [...rows, totals]);
    else if (kind === "excel")
      downloadExcel(base, "Trial Balance", headers, rows, brand, `${asOfLabel} · ${cur}`);
    else if (kind === "pdf")
      openPrintableDocument({
        filename: base,
        badge: "TRIAL BALANCE",
        title: `General Ledger Trial Balance (${cur})`,
        subtitle: `${asOfLabel} · ${books.postedJournalsCount} posted journal(s)`,
        documentNo: `TB-${stamp}`,
        status: books.tbBalanced ? "balanced" : "blocked",
        brand,
        meta: [
          { label: "Reporting Currency", value: cur },
          { label: "Accounting Basis", value: String(config.accounting_basis || "accrual").toUpperCase() },
          { label: "Posted Journals", value: String(books.postedJournalsCount) },
          { label: "Agreement Check", value: books.tbBalanced ? "Dr = Cr (0.00 variance)" : `Variance ${fmtMoney(books.tbVariance, prec)}` },
        ],
        tables: [{ caption: `Trial Balance (${books.trialBalance.length} active accounts)`, headers, rows, numericColumns: [3, 4, 5, 6], totalsRow: totals }],
      });
    else {
      const text = buildShareText({
        brand,
        docLabel: "Trial Balance",
        documentNo: `TB-${stamp}`,
        lines: [
          ["As Of", asOfLabel],
          ["Currency", cur],
          ["Posted Journals", String(books.postedJournalsCount)],
          ["Total Debits", `${cur} ${fmtMoney(books.tbTotalDebit, prec)}`],
          ["Total Credits", `${cur} ${fmtMoney(books.tbTotalCredit, prec)}`],
          ["Agreement", books.tbBalanced ? "BALANCED (0.00 variance)" : `VARIANCE ${fmtMoney(books.tbVariance, prec)}`],
        ],
      });
      if (kind === "email") shareViaEmail(`${brand.name} — Trial Balance (${asOfLabel})`, text);
      else shareViaWhatsApp(text);
    }
  }

  function exportBalanceSheet(kind: "pdf" | "csv" | "excel" | "email" | "whatsapp") {
    const headers = ["Section", "Code", "Account", `Balance (${cur})`];
    const rows: (string | number)[][] = [
      ...books.currentAssetRows.map((r) => ["Current Assets", r.code, r.name, Number(r.normalBalance.toFixed(prec))]),
      ["Subtotal", "", "Total Current Assets", Number(books.totalCurrentAssets.toFixed(prec))],
      ...books.nonCurrentAssetRows.map((r) => ["Non-Current Assets", r.code, r.name, Number(r.normalBalance.toFixed(prec))]),
      ["Subtotal", "", "Total Non-Current Assets", Number(books.totalNonCurrentAssets.toFixed(prec))],
      ["TOTAL ASSETS", "", "Total Assets", Number(books.totalAssets.toFixed(prec))],
      ...books.liabilityRows.map((r) => ["Liabilities", r.code, r.name, Number(r.normalBalance.toFixed(prec))]),
      ["Subtotal", "", "Total Liabilities", Number(books.totalLiabilities.toFixed(prec))],
      ...books.equityRows.map((r) => ["Partnership Equity", r.code, r.name, Number(r.normalBalance.toFixed(prec))]),
      ["Partnership Equity", "—", "Cumulative Unclosed Net Profit / (Loss)", Number(books.cumulativeNetProfit.toFixed(prec))],
      ["Subtotal", "", "Total Equity (incl. Net Profit)", Number(books.totalEquityWithEarnings.toFixed(prec))],
      ["TOTAL L + E", "", "Total Liabilities & Equity", Number(books.totalLiabilitiesAndEquity.toFixed(prec))],
    ];
    const base = `asp-balance-sheet-${stamp}`;
    if (kind === "csv") downloadCsv(base, headers, rows);
    else if (kind === "excel")
      downloadExcel(base, "Balance Sheet", headers, rows, brand, `${asOfLabel} · ${cur}`);
    else if (kind === "pdf")
      openPrintableDocument({
        filename: base,
        badge: "BALANCE SHEET",
        title: `Statement of Financial Position (${cur})`,
        subtitle: `${asOfLabel} · IFRS for SMEs partnership format`,
        documentNo: `BS-${stamp}`,
        status: books.equationBalanced ? "balanced" : "blocked",
        brand,
        highlightAmount: {
          label: "Total Assets = Total Liabilities & Equity",
          value: `${cur} ${fmtMoney(books.totalAssets, prec)}`,
          note: books.equationBalanced ? "Accounting equation verified (0.00 variance)" : `Variance: ${fmtMoney(books.equationVariance, prec)}`,
        },
        tables: [
          { caption: "Statement of Financial Position", headers, rows, numericColumns: [3] },
          {
            caption: `Income Statement Tie-In (${periodLabel})`,
            headers: ["Class", "Code", "Account", `Amount (${cur})`],
            rows: [
              ...books.revenueRows.map((r) => ["Revenue", r.code, r.name, Number(r.normalBalance.toFixed(prec))]),
              ...books.expenseRows.map((r) => ["Expense", r.code, r.name, Number((-r.normalBalance).toFixed(prec))]),
            ],
            numericColumns: [3],
            totalsRow: ["", "", "Net Profit / (Loss) for Period", fmtMoney(books.netProfitPeriod, prec)],
          },
        ],
      });
    else {
      const text = buildShareText({
        brand,
        docLabel: "Balance Sheet",
        documentNo: `BS-${stamp}`,
        lines: [
          ["As Of", asOfLabel],
          ["Total Assets", `${cur} ${fmtMoney(books.totalAssets, prec)}`],
          ["Total Liabilities", `${cur} ${fmtMoney(books.totalLiabilities, prec)}`],
          ["Total Equity (incl. Earnings)", `${cur} ${fmtMoney(books.totalEquityWithEarnings, prec)}`],
          ["Net Profit (Period)", `${cur} ${fmtMoney(books.netProfitPeriod, prec)}`],
          ["Equation Check", books.equationBalanced ? "A = L + E (BALANCED)" : `Variance ${fmtMoney(books.equationVariance, prec)}`],
        ],
      });
      if (kind === "email") shareViaEmail(`${brand.name} — Balance Sheet (${asOfLabel})`, text);
      else shareViaWhatsApp(text);
    }
  }

  function exportCashFlow(kind: "pdf" | "csv" | "excel" | "email" | "whatsapp") {
    const headers = ["Category", "Date", "Journal", "Description", "Cash / Wallet Account", "Counterparty", `Net Flow (${cur})`];
    const rows = books.cashFlowItems.map((x) => [
      x.category.toUpperCase(),
      x.entryDate,
      x.journalNo,
      x.description,
      x.cashAccount,
      x.counterparty,
      Number(x.amount.toFixed(prec)),
    ]);
    const base = `asp-cash-flow-${stamp}`;
    if (kind === "csv") downloadCsv(base, headers, rows);
    else if (kind === "excel")
      downloadExcel(base, "Cash Flow Statement", headers, rows, brand, `${periodLabel} · ${cur}`);
    else if (kind === "pdf")
      openPrintableDocument({
        filename: base,
        badge: "CASH FLOW STATEMENT",
        title: `Statement of Cash Flows — Direct Method (${cur})`,
        subtitle: `${periodLabel} · Reconciled to Balance Sheet Cash & Bank`,
        documentNo: `CF-${stamp}`,
        status: books.cashFlowBalanced ? "balanced" : "blocked",
        brand,
        meta: [
          { label: "Opening Cash", value: `${cur} ${fmtMoney(books.openingCash, prec)}` },
          { label: "Operating Activities", value: `${cur} ${fmtMoney(books.operatingCash, prec)}` },
          { label: "Investing Activities", value: `${cur} ${fmtMoney(books.investingCash, prec)}` },
          { label: "Financing Activities", value: `${cur} ${fmtMoney(books.financingCash, prec)}` },
        ],
        highlightAmount: {
          label: "Closing Cash & Cash Equivalents",
          value: `${cur} ${fmtMoney(books.closingCashComputed, prec)}`,
          note: books.cashFlowBalanced
            ? `Matches Balance Sheet Cash (${cur} ${fmtMoney(books.totalCashBalance, prec)})`
            : `Variance vs Balance Sheet: ${fmtMoney(books.cashFlowVariance, prec)}`,
        },
        tables: [{ caption: "Posted Cash & Wallet Movements", headers, rows, numericColumns: [6], totalsRow: ["", "", "", "", "", "Net Cash Change", fmtMoney(books.netCashChangePeriod, prec)] }],
      });
    else {
      const text = buildShareText({
        brand,
        docLabel: "Cash Flow Statement",
        documentNo: `CF-${stamp}`,
        lines: [
          ["Period", periodLabel],
          ["Opening Cash", `${cur} ${fmtMoney(books.openingCash, prec)}`],
          ["Operating", `${cur} ${fmtMoney(books.operatingCash, prec)}`],
          ["Investing", `${cur} ${fmtMoney(books.investingCash, prec)}`],
          ["Financing", `${cur} ${fmtMoney(books.financingCash, prec)}`],
          ["Closing Cash", `${cur} ${fmtMoney(books.closingCashComputed, prec)}`],
          ["Tie-Out to Balance Sheet", books.cashFlowBalanced ? "EXACT MATCH" : `Variance ${fmtMoney(books.cashFlowVariance, prec)}`],
        ],
      });
      if (kind === "email") shareViaEmail(`${brand.name} — Cash Flow Statement (${periodLabel})`, text);
      else shareViaWhatsApp(text);
    }
  }

  async function saveReconciliation(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg("");
    setStatusMsg("");
    if (!recAcctId) {
      setErrMsg("Select an active cash, bank, or mobile-wallet account.");
      return;
    }
    setBusy(true);
    try {
      const db = createClient();
      const { error: rErr } = await db.rpc("save_accounting_reconciliation", {
        p_values: {
          account_id: recAcctId,
          statement_date: recDate,
          statement_currency: recCur,
          statement_balance: recStmtBal,
          fx_rate_used: recCur !== cur ? recFxRate : "1",
          fx_rate_quote: recFxQuote,
          fx_rate_source: recCur !== cur ? recFxSource : "",
          outstanding_deposits: recOutDep || "0",
          outstanding_payments: recOutPay || "0",
          reference_note: recNote,
        },
      });
      if (rErr) {
        setErrMsg(rErr.message);
      } else {
        setStatusMsg("Reconciliation draft saved and compared against the live posted General Ledger balance.");
        setRecStmtBal("");
        setRecOutDep("0");
        setRecOutPay("0");
        setRecNote("");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function approveReconciliation(id: string) {
    setErrMsg("");
    setStatusMsg("");
    setBusy(true);
    try {
      const db = createClient();
      const { error: rErr } = await db.rpc("approve_accounting_reconciliation", { p_id: id });
      if (rErr) setErrMsg(rErr.message);
      else {
        setStatusMsg("Reconciliation approved & locked as RECONCILED.");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  const recStmtRepPreview =
    recStmtBal !== ""
      ? recCur !== cur
        ? translateAmount(Number(recStmtBal), recCur, cur, Number(recFxRate), recFxQuote, prec)
        : Number(recStmtBal)
      : 0;
  const recAdjPreview = recStmtRepPreview + Number(recOutDep || 0) - Number(recOutPay || 0);
  const recDiffPreview = recAdjPreview - selectedRecLedgerBal;

  const txCurrencies: string[] =
    Array.isArray(config.transaction_currencies) && config.transaction_currencies.length > 0
      ? config.transaction_currencies
      : [cur, "ZWG"];

  const h = headings[view];
  const ledgerAcctId = selectedAccountId || books.trialBalance[0]?.id || accounts[0]?.id || "";
  const ledgerRows = ledgerAcctId ? books.ledgerByAccount.get(ledgerAcctId) || [] : [];
  const ledgerAcct = accountMap.get(ledgerAcctId);

  return (
    <>
      <div className="page-heading">
        <ModuleHeading section={h.kicker} title={h.title} description={h.desc} />
        <div className="heading-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link className="exec-button ghost" href="/finance/accounting">
            <BookOpenCheck size={14} /> Accounting Controls
          </Link>
          <Link className="exec-button ghost" href="/finance/reports">
            Reports Centre <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>

      {/* Navigation tabs between all 4 live books */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-body" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            {[
              ["ledger", "/finance/ledger", "General Ledger & Trial Balance"],
              ["balance-sheet", "/finance/balance-sheet", "Balance Sheet & P&L"],
              ["cash-flow", "/finance/cash-flow", "Cash Flow (IAS 7)"],
              ["reconciliation", "/finance/reconciliation", "Reconciliation & Tie-Out"],
            ].map(([id, href, label]) => (
              <Link
                key={id}
                href={href}
                className={`table-tab ${view === id ? "selected" : ""}`}
                style={{ textDecoration: "none" }}
              >
                {label}
              </Link>
            ))}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 11 }}>
            <Calendar size={13} />
            {(view === "cash-flow" || view === "balance-sheet") && (
              <input
                type="date"
                aria-label="From date"
                className="workspace-input"
                style={{ width: 138, padding: "5px 8px", fontSize: 11 }}
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            )}
            <input
              type="date"
              aria-label="As of / To date"
              className="workspace-input"
              style={{ width: 138, padding: "5px 8px", fontSize: 11 }}
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
            {(fromDate || toDate) && (
              <button
                type="button"
                className="exec-button ghost"
                style={{ padding: "5px 9px", fontSize: 11 }}
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                }}
              >
                Reset dates
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Cross-Book Mathematical Agreement Banner */}
      <div
        className={books.booksInAgreement ? "governance-success" : "error-note"}
        style={{ display: "flex", alignItems: "flex-start", gap: 11, marginBottom: 18 }}
      >
        {books.booksInAgreement ? (
          <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        ) : (
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        )}
        <div style={{ flex: 1 }}>
          <strong>
            {books.booksInAgreement
              ? `All books in mathematical agreement (${cur}).`
              : `Book disagreement detected — investigate immediately.`}
          </strong>{" "}
          Trial Balance: <strong>Dr {fmtMoney(books.tbTotalDebit, prec)} = Cr {fmtMoney(books.tbTotalCredit, prec)}</strong>{" "}
          · Equation: <strong>A ({fmtMoney(books.totalAssets, prec)}) = L ({fmtMoney(books.totalLiabilities, prec)}) + E ({fmtMoney(books.totalEquityWithEarnings, prec)})</strong>{" "}
          · Cash Flow Closing ({fmtMoney(books.closingCashComputed, prec)}) = BS Cash ({fmtMoney(books.totalCashBalance, prec)}) ·{" "}
          <span>{books.postedJournalsCount} posted journal(s)</span>
          {books.draftJournalsCount + books.approvedJournalsCount > 0 && (
            <span> · {books.draftJournalsCount} draft / {books.approvedJournalsCount} awaiting execution (excluded until posted)</span>
          )}
          {books.missingClasses.length > 0 && (
            <div style={{ marginTop: 4, fontSize: 11, color: "#d9c08e" }}>
              Chart notice: No active reviewed accounts yet in{" "}
              <strong>{books.missingClasses.join(", ")}</strong>.{" "}
              <Link href="/finance/accounting" style={{ color: "#9dd8c6", textDecoration: "underline" }}>
                Load starter partnership accounts →
              </Link>
            </div>
          )}
        </div>
      </div>

      {error && <p className="error-note" role="alert">{error}</p>}
      {errMsg && <p className="error-note" role="alert">{errMsg}</p>}
      {statusMsg && <p className="governance-success" role="status">{statusMsg}</p>}

      {/* ===================== VIEW 1: GENERAL LEDGER & TRIAL BALANCE ===================== */}
      {view === "ledger" && (
        <div style={{ display: "grid", gap: 18 }}>
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Trial Balance ({cur})</h2>
                <p>{asOfLabel} · strictly posted double-entry journals</p>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="exec-button ghost" onClick={() => exportTrialBalance("pdf")}><Printer size={12} /> PDF</button>
                <button type="button" className="exec-button ghost" onClick={() => exportTrialBalance("csv")}><Download size={12} /> CSV</button>
                <button type="button" className="exec-button ghost" onClick={() => exportTrialBalance("excel")}><FileSpreadsheet size={12} /> Excel</button>
                <button type="button" className="exec-button ghost" onClick={() => exportTrialBalance("email")}><Mail size={12} /> Email</button>
                <button type="button" className="exec-button ghost" onClick={() => exportTrialBalance("whatsapp")}><MessageCircle size={12} /> WhatsApp</button>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr>
                    <th>CODE</th>
                    <th>ACCOUNT</th>
                    <th>CLASS</th>
                    <th>TOTAL DR ({cur})</th>
                    <th>TOTAL CR ({cur})</th>
                    <th>NET DR ({cur})</th>
                    <th>NET CR ({cur})</th>
                    <th>LEDGER</th>
                  </tr>
                </thead>
                <tbody>
                  {books.trialBalance.map((r) => (
                    <tr key={r.id}>
                      <td className="table-id">{r.code}</td>
                      <td>
                        <strong>{r.name}</strong>
                        {r.isContra && <small>Contra account</small>}
                      </td>
                      <td><span className="badge neutral">{r.classification}</span></td>
                      <td>{fmtMoney(r.debit, prec)}</td>
                      <td>{fmtMoney(r.credit, prec)}</td>
                      <td>{r.netDebit ? fmtMoney(r.netDebit, prec) : "—"}</td>
                      <td>{r.netCredit ? fmtMoney(r.netCredit, prec) : "—"}</td>
                      <td>
                        <button
                          type="button"
                          className="exec-button ghost"
                          style={{ padding: "4px 8px", fontSize: 10 }}
                          onClick={() => setSelectedAccountId(r.id)}
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!books.trialBalance.length && (
                    <tr>
                      <td colSpan={8}>
                        <div className="empty-state">
                          <h3>No posted journal entries yet</h3>
                          <p>
                            Once a balanced journal is prepared, approved, and executed in{" "}
                            <Link href="/finance/accounting" style={{ color: "#9dd8c6", textDecoration: "underline" }}>
                              Accounting Controls
                            </Link>
                            , your Trial Balance updates automatically.
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
                {books.trialBalance.length > 0 && (
                  <tfoot>
                    <tr style={{ background: "#111923", fontWeight: 700 }}>
                      <td colSpan={3}><strong>TOTALS ({books.tbBalanced ? "BALANCED" : "VARIANCE"})</strong></td>
                      <td><strong>{fmtMoney(books.tbTotalDebit, prec)}</strong></td>
                      <td><strong>{fmtMoney(books.tbTotalCredit, prec)}</strong></td>
                      <td><strong>{fmtMoney(books.tbNetDebit, prec)}</strong></td>
                      <td><strong>{fmtMoney(books.tbNetCredit, prec)}</strong></td>
                      <td><span className={`badge ${books.tbBalanced ? "" : "red"}`}>{books.tbBalanced ? "Dr = Cr" : fmtMoney(books.tbVariance, prec)}</span></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </section>

          {/* Individual Account Ledger Card */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Account Ledger (Running Balance)</h2>
                <p>Select any account from your Chart of Accounts to inspect posted lines and original FX amounts</p>
              </div>
              <select
                className="workspace-input"
                style={{ maxWidth: 320, fontSize: 12 }}
                value={ledgerAcctId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.account_code} · {a.account_name} ({a.classification})
                  </option>
                ))}
              </select>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>JOURNAL</th>
                    <th>NARRATION / MEMO</th>
                    <th>SOURCE / FX</th>
                    <th>DR ({cur})</th>
                    <th>CR ({cur})</th>
                    <th>RUNNING BAL ({cur})</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerRows.map((row, idx) => (
                    <tr key={`${row.journalId}-${idx}`}>
                      <td>{row.entryDate}</td>
                      <td className="table-id">{row.journalNo}</td>
                      <td style={{ whiteSpace: "normal", minWidth: 220 }}>
                        <strong>{row.narration}</strong>
                        {row.memo && <small>{row.memo}</small>}
                      </td>
                      <td style={{ whiteSpace: "normal" }}>
                        {row.sourceEntity && <span className="badge blue" style={{ marginRight: 4 }}>{row.sourceEntity}</span>}
                        {row.fxLabel ? (
                          <small>
                            {row.currency} {fmtMoney(row.txDebit || row.txCredit, prec)} @ {row.fxLabel}
                            {row.fxSource ? ` (${row.fxSource})` : ""}
                          </small>
                        ) : (
                          <small>{cur}</small>
                        )}
                      </td>
                      <td>{row.debit ? fmtMoney(row.debit, prec) : "—"}</td>
                      <td>{row.credit ? fmtMoney(row.credit, prec) : "—"}</td>
                      <td><strong>{fmtMoney(row.runningBalance, prec)}</strong></td>
                    </tr>
                  ))}
                  {!ledgerRows.length && (
                    <tr>
                      <td colSpan={7}>
                        <div className="empty-state" style={{ padding: "24px 12px" }}>
                          <h3>No posted lines for {ledgerAcct ? `${ledgerAcct.account_code} · ${ledgerAcct.account_name}` : "this account"}</h3>
                          <p>Posted debits and credits will display here in chronological order with exact running balances.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* 10 Fundamental Accounting Concepts Compliance Monitor */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Accounting Concepts &amp; Controls Monitor</h2>
                <p>Live verification of core IFRS / IFRS for SMEs principles and internal controls</p>
              </div>
              <span className="badge">
                {books.concepts.filter((c) => c.status === "verified").length} / {books.concepts.length} Verified
              </span>
            </div>
            <ul className="decision-list">
              {books.concepts.map((c) => (
                <li key={c.name}>
                  <div>
                    <strong>
                      {c.name} <small style={{ color: "#8f9faf", fontWeight: 400 }}>· {c.standard}</small>
                    </strong>
                    <p>{c.detail}</p>
                  </div>
                  <span className={`badge ${c.status === "verified" ? "" : "amber"}`}>
                    {c.status === "verified" ? "Verified" : "Attention"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* ===================== VIEW 2: BALANCE SHEET & P&L TIE-IN ===================== */}
      {view === "balance-sheet" && (
        <div style={{ display: "grid", gap: 18 }}>
          <div className="stat-grid">
            {[
              { label: "Total Assets", value: `${cur} ${fmtMoney(books.totalAssets, prec)}`, note: `Current ${fmtMoney(books.totalCurrentAssets, prec)} · Non-current ${fmtMoney(books.totalNonCurrentAssets, prec)}` },
              { label: "Total Liabilities", value: `${cur} ${fmtMoney(books.totalLiabilities, prec)}`, note: `Incl. Customer Advances ${fmtMoney(books.totalCustomerAdvances, prec)}` },
              { label: "Partnership Equity + Earnings", value: `${cur} ${fmtMoney(books.totalEquityWithEarnings, prec)}`, note: `Capital/Current ${fmtMoney(books.totalEquityAccounts, prec)} · Net Profit ${fmtMoney(books.cumulativeNetProfit, prec)}` },
              { label: "Equation Variance (A − L − E)", value: `${cur} ${fmtMoney(books.equationVariance, prec)}`, note: books.equationBalanced ? "✓ Strict agreement" : "⚠ Out of balance" },
            ].map((k) => (
              <div className="stat-card" key={k.label}>
                <div className="stat-top"><span>{k.label}</span></div>
                <div className="stat-value" style={{ fontSize: 22, marginTop: 12 }}>{k.value}</div>
                <div className="stat-bottom">{k.note}</div>
              </div>
            ))}
          </div>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Statement of Financial Position ({cur})</h2>
                <p>{asOfLabel} · Contra accounts netted within their class</p>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="exec-button ghost" onClick={() => exportBalanceSheet("pdf")}><Printer size={12} /> PDF</button>
                <button type="button" className="exec-button ghost" onClick={() => exportBalanceSheet("csv")}><Download size={12} /> CSV</button>
                <button type="button" className="exec-button ghost" onClick={() => exportBalanceSheet("excel")}><FileSpreadsheet size={12} /> Excel</button>
                <button type="button" className="exec-button ghost" onClick={() => exportBalanceSheet("email")}><Mail size={12} /> Email</button>
                <button type="button" className="exec-button ghost" onClick={() => exportBalanceSheet("whatsapp")}><MessageCircle size={12} /> WhatsApp</button>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>SECTION</th><th>CODE</th><th>ACCOUNT</th><th>BALANCE ({cur})</th></tr>
                </thead>
                <tbody>
                  {books.currentAssetRows.map((r) => (
                    <tr key={r.id}><td>Current Assets</td><td className="table-id">{r.code}</td><td>{r.name}</td><td>{fmtMoney(r.normalBalance, prec)}</td></tr>
                  ))}
                  <tr style={{ background: "#11192350" }}><td colSpan={3}><strong>Total Current Assets</strong></td><td><strong>{fmtMoney(books.totalCurrentAssets, prec)}</strong></td></tr>
                  {books.nonCurrentAssetRows.map((r) => (
                    <tr key={r.id}><td>Non-Current Assets</td><td className="table-id">{r.code}</td><td>{r.name}</td><td>{fmtMoney(r.normalBalance, prec)}</td></tr>
                  ))}
                  <tr style={{ background: "#11192350" }}><td colSpan={3}><strong>Total Non-Current Assets</strong></td><td><strong>{fmtMoney(books.totalNonCurrentAssets, prec)}</strong></td></tr>
                  <tr style={{ background: "#182834" }}><td colSpan={3}><strong>TOTAL ASSETS</strong></td><td><strong>{cur} {fmtMoney(books.totalAssets, prec)}</strong></td></tr>

                  {books.liabilityRows.map((r) => (
                    <tr key={r.id}><td>Liabilities</td><td className="table-id">{r.code}</td><td>{r.name}</td><td>{fmtMoney(r.normalBalance, prec)}</td></tr>
                  ))}
                  <tr style={{ background: "#11192350" }}><td colSpan={3}><strong>Total Liabilities</strong></td><td><strong>{fmtMoney(books.totalLiabilities, prec)}</strong></td></tr>

                  {books.equityRows.map((r) => (
                    <tr key={r.id}><td>Partnership Equity</td><td className="table-id">{r.code}</td><td>{r.name}</td><td>{fmtMoney(r.normalBalance, prec)}</td></tr>
                  ))}
                  {fromDate && Math.abs(books.priorUnclosedEarnings) >= 0.005 && (
                    <tr><td>Partnership Equity</td><td className="table-id">—</td><td>Prior-period unclosed earnings (before {fromDate})</td><td>{fmtMoney(books.priorUnclosedEarnings, prec)}</td></tr>
                  )}
                  <tr><td>Partnership Equity</td><td className="table-id">—</td><td>{fromDate ? `Period Net Profit / (Loss) (${periodLabel})` : "Current Unclosed Net Profit / (Loss)"}</td><td>{fmtMoney(books.netProfitPeriod, prec)}</td></tr>
                  <tr style={{ background: "#11192350" }}><td colSpan={3}><strong>Total Equity (incl. Earnings)</strong></td><td><strong>{fmtMoney(books.totalEquityWithEarnings, prec)}</strong></td></tr>
                  <tr style={{ background: "#182834" }}><td colSpan={3}><strong>TOTAL LIABILITIES &amp; EQUITY</strong></td><td><strong>{cur} {fmtMoney(books.totalLiabilitiesAndEquity, prec)}</strong></td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Income Statement Tie-In (Profit &amp; Loss · {cur})</h2>
                <p>{periodLabel} · Feeds directly into Partnership Equity above</p>
              </div>
              <span className={`badge ${books.netProfitPeriod >= 0 ? "" : "red"}`}>
                Net {books.netProfitPeriod >= 0 ? "Profit" : "Loss"}: {cur} {fmtMoney(books.netProfitPeriod, prec)}
              </span>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>CLASS</th><th>CODE</th><th>ACCOUNT</th><th>AMOUNT ({cur})</th></tr>
                </thead>
                <tbody>
                  {books.revenueRows.map((r) => (
                    <tr key={r.id}><td>Revenue</td><td className="table-id">{r.code}</td><td>{r.name}</td><td>{fmtMoney(r.normalBalance, prec)}</td></tr>
                  ))}
                  <tr style={{ background: "#11192350" }}><td colSpan={3}><strong>Total Revenue (net of discounts)</strong></td><td><strong>{fmtMoney(books.totalRevenue, prec)}</strong></td></tr>
                  {books.expenseRows.map((r) => (
                    <tr key={r.id}><td>Expense</td><td className="table-id">{r.code}</td><td>{r.name}</td><td>({fmtMoney(r.normalBalance, prec)})</td></tr>
                  ))}
                  <tr style={{ background: "#11192350" }}><td colSpan={3}><strong>Total Expenses</strong></td><td><strong>({fmtMoney(books.totalExpenses, prec)})</strong></td></tr>
                  <tr style={{ background: "#182834" }}><td colSpan={3}><strong>NET PROFIT / (LOSS) FOR PERIOD</strong></td><td><strong>{cur} {fmtMoney(books.netProfitPeriod, prec)}</strong></td></tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ===================== VIEW 3: CASH FLOW (IAS 7) ===================== */}
      {view === "cash-flow" && (
        <div style={{ display: "grid", gap: 18 }}>
          <div className="stat-grid">
            {[
              { label: "Opening Cash", value: `${cur} ${fmtMoney(books.openingCash, prec)}`, note: fromDate ? `Prior to ${fromDate}` : "At inception" },
              { label: "Operating Cash Flow", value: `${cur} ${fmtMoney(books.operatingCash, prec)}`, note: "Student fees, advances & operating expenses" },
              { label: "Investing Cash Flow", value: `${cur} ${fmtMoney(books.investingCash, prec)}`, note: "Computers, equipment & furniture" },
              { label: "Financing Cash Flow", value: `${cur} ${fmtMoney(books.financingCash, prec)}`, note: "Partner capital, drawings & loans" },
            ].map((k) => (
              <div className="stat-card" key={k.label}>
                <div className="stat-top"><span>{k.label}</span></div>
                <div className="stat-value" style={{ fontSize: 22, marginTop: 12 }}>{k.value}</div>
                <div className="stat-bottom">{k.note}</div>
              </div>
            ))}
          </div>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Statement of Cash Flows — Direct Method ({cur})</h2>
                <p>
                  {periodLabel} · Internal wallet-to-bank transfers net to zero and are excluded. Closing Cash:{" "}
                  <strong>{cur} {fmtMoney(books.closingCashComputed, prec)}</strong> (Balance Sheet Cash:{" "}
                  <strong>{cur} {fmtMoney(books.totalCashBalance, prec)}</strong>)
                </p>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="exec-button ghost" onClick={() => exportCashFlow("pdf")}><Printer size={12} /> PDF</button>
                <button type="button" className="exec-button ghost" onClick={() => exportCashFlow("csv")}><Download size={12} /> CSV</button>
                <button type="button" className="exec-button ghost" onClick={() => exportCashFlow("excel")}><FileSpreadsheet size={12} /> Excel</button>
                <button type="button" className="exec-button ghost" onClick={() => exportCashFlow("email")}><Mail size={12} /> Email</button>
                <button type="button" className="exec-button ghost" onClick={() => exportCashFlow("whatsapp")}><MessageCircle size={12} /> WhatsApp</button>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>ACTIVITY</th><th>DATE</th><th>JOURNAL</th><th>DESCRIPTION</th><th>CASH / WALLET</th><th>COUNTERPARTY</th><th>NET FLOW ({cur})</th></tr>
                </thead>
                <tbody>
                  {books.cashFlowItems.map((x, i) => (
                    <tr key={`${x.journalNo}-${i}`}>
                      <td><span className="badge blue">{x.category}</span></td>
                      <td>{x.entryDate}</td>
                      <td className="table-id">{x.journalNo}</td>
                      <td style={{ whiteSpace: "normal", minWidth: 180 }}>
                        <strong>{x.description}</strong>
                        {x.fxLabel && <small>FX: {x.fxLabel}</small>}
                      </td>
                      <td>{x.cashAccount}</td>
                      <td>{x.counterparty}</td>
                      <td><strong style={{ color: x.amount >= 0 ? "#b5d8c8" : "#eab1b1" }}>{x.amount >= 0 ? "+" : ""}{fmtMoney(x.amount, prec)}</strong></td>
                    </tr>
                  ))}
                  {!books.cashFlowItems.length && (
                    <tr>
                      <td colSpan={7}>
                        <div className="empty-state">
                          <h3>No posted cash or wallet movements in this period</h3>
                          <p>Posted receipts, deposits, expenses, capital injections, and drawings hitting cash, POSB, EcoCash, InnBucks, or OneMoney appear here automatically.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr style={{ background: "#11192350" }}><td colSpan={6}><strong>Net Change in Cash &amp; Cash Equivalents</strong></td><td><strong>{cur} {fmtMoney(books.netCashChangePeriod, prec)}</strong></td></tr>
                  <tr style={{ background: "#182834" }}><td colSpan={6}><strong>CLOSING CASH (= Balance Sheet Cash &amp; Bank)</strong></td><td><strong>{cur} {fmtMoney(books.closingCashComputed, prec)}</strong></td></tr>
                </tfoot>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ===================== VIEW 4: RECONCILIATION & SUB-LEDGER TIE-OUT ===================== */}
      {view === "reconciliation" && (
        <div style={{ display: "grid", gap: 18 }}>
          {/* Sub-Ledger <-> General Ledger Agreement Summary */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Sub-Ledger ↔ General Ledger Agreement</h2>
                <p>Ensures every issued invoice, verified receipt, and approved/paid expense is posted into the General Ledger</p>
              </div>
              <span className={`badge ${books.totalUnpostedSubledger === 0 ? "" : "amber"}`}>
                {books.totalUnpostedSubledger === 0
                  ? "All eligible docs linked"
                  : `${books.totalUnpostedSubledger} awaiting GL journal`}
              </span>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>SUB-LEDGER</th><th>TOTAL DOCS</th><th>ELIGIBLE FOR GL</th><th>POSTED TO GL</th><th>DRAFT / APPROVED</th><th>UNPOSTED</th></tr>
                </thead>
                <tbody>
                  {books.subledgerTieOuts.map((t) => (
                    <tr key={t.entity}>
                      <td><strong>{t.label}</strong></td>
                      <td>{t.totalCount}</td>
                      <td>{t.eligibleCount}</td>
                      <td><span className="badge">{t.linkedPostedCount}</span></td>
                      <td><span className="badge blue">{t.linkedPendingCount}</span></td>
                      <td><span className={`badge ${t.unpostedEligibleCount ? "amber" : "neutral"}`}>{t.unpostedEligibleCount}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {unpostedSubledgerRows.length > 0 && (
              <div className="panel-body" style={{ borderTop: "1px solid var(--stroke)" }}>
                <h3 style={{ margin: "0 0 10px", fontSize: 13 }}>Unposted Eligible Documents — Prepare Linked GL Journal</h3>
                <div className="table-overflow">
                  <table className="exec-table">
                    <thead>
                      <tr><th>TYPE</th><th>DOC #</th><th>DATE</th><th>AMOUNT</th><th>ACTION</th></tr>
                    </thead>
                    <tbody>
                      {unpostedSubledgerRows.map((u) => (
                        <tr key={`${u.entity}-${u.id}`}>
                          <td><span className="badge neutral">{u.entity}</span></td>
                          <td><strong>{u.docNo}</strong></td>
                          <td>{String(u.defaultDate).slice(0, 10)}</td>
                          <td>{u.currency} {fmtMoney(u.amount, prec)}</td>
                          <td>
                            <button
                              type="button"
                              className="exec-button primary"
                              style={{ padding: "5px 10px", fontSize: 11 }}
                              onClick={() => setModalTarget(u)}
                            >
                              <ArrowRightLeft size={12} /> Prepare GL Journal
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          {/* Bank / Mobile-Wallet Reconciliation Form */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>New Bank / Mobile-Wallet Statement Reconciliation</h2>
                <p>Compare an actual POSB, EcoCash, InnBucks, OneMoney, or Petty Cash statement against the live posted GL balance</p>
              </div>
            </div>
            <form className="panel-body" onSubmit={saveReconciliation} style={{ display: "grid", gap: 14 }}>
              <div className="governance-form-grid">
                <label className="governance-field">
                  <span>Cash / Bank / Wallet Account *</span>
                  <select value={recAcctId} onChange={(e) => setRecAcctId(e.target.value)} required>
                    <option value="">Select reviewed account…</option>
                    {cashAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.account_code} · {a.account_name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="governance-field">
                  <span>Statement Date *</span>
                  <input type="date" required value={recDate} onChange={(e) => setRecDate(e.target.value)} />
                </label>
                <label className="governance-field">
                  <span>Statement Currency *</span>
                  <select value={recCur} onChange={(e) => setRecCur(e.target.value)}>
                    {txCurrencies.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label className="governance-field">
                  <span>Closing Statement Balance ({recCur}) *</span>
                  <input type="number" step="any" required value={recStmtBal} onChange={(e) => setRecStmtBal(e.target.value)} placeholder="0.00" />
                </label>
                {recCur !== cur && (
                  <>
                    <label className="governance-field">
                      <span>Closing FX Quote Direction</span>
                      <select value={recFxQuote} onChange={(e) => setRecFxQuote(e.target.value as any)}>
                        <option value="tx_per_reporting">1 {cur} = X {recCur} (e.g. 26.50)</option>
                        <option value="reporting_per_tx">1 {recCur} = X {cur}</option>
                      </select>
                    </label>
                    <label className="governance-field">
                      <span>Period-End Closing Rate *</span>
                      <input type="number" step="any" min="0.00000001" required value={recFxRate} onChange={(e) => setRecFxRate(e.target.value)} placeholder="RBZ closing mid-rate" />
                    </label>
                    <label className="governance-field governance-field-wide">
                      <span>Closing Rate Source *</span>
                      <input type="text" required value={recFxSource} onChange={(e) => setRecFxSource(e.target.value)} />
                    </label>
                  </>
                )}
                <label className="governance-field">
                  <span>Add: Deposits in Transit ({cur})</span>
                  <input type="number" step="any" value={recOutDep} onChange={(e) => setRecOutDep(e.target.value)} />
                </label>
                <label className="governance-field">
                  <span>Less: Outstanding Payments ({cur})</span>
                  <input type="number" step="any" value={recOutPay} onChange={(e) => setRecOutPay(e.target.value)} />
                </label>
                <label className="governance-field governance-field-wide">
                  <span>Statement Reference / Notes</span>
                  <input type="text" value={recNote} onChange={(e) => setRecNote(e.target.value)} placeholder="e.g. POSB USD statement PDF #2026-12" />
                </label>
              </div>

              {recAcctId && (
                <div className="info-note" style={{ margin: 0 }}>
                  <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                  <span>
                    Adjusted Statement: <strong>{cur} {fmtMoney(recAdjPreview, prec)}</strong> · Posted GL Balance as at {recDate}:{" "}
                    <strong>{cur} {fmtMoney(selectedRecLedgerBal, prec)}</strong> · Difference:{" "}
                    <strong style={{ color: Math.abs(recDiffPreview) < 0.005 ? "#b5d8c8" : "#eab1b1" }}>
                      {cur} {fmtMoney(recDiffPreview, prec)}
                    </strong>
                    {Math.abs(recDiffPreview) >= 0.005 && " (Post bank charges, IMTT, missing receipts, or IAS 21 period-end FX revaluation journal until difference is 0.00.)"}
                  </span>
                </div>
              )}

              <div className="governance-save-row" style={{ marginTop: 0 }}>
                <span className="quiet-note">Only reconciliations with a 0.00 difference can be approved as Reconciled.</span>
                <button type="submit" className="exec-button primary" disabled={busy}>
                  {busy ? <><Loader2 size={14} className="animate-spin" /> Saving…</> : <><Save size={14} /> Save reconciliation draft</>}
                </button>
              </div>
            </form>
          </section>

          {/* Saved Reconciliations History */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Saved Statement Reconciliations ({reconciliations.length})</h2>
                <p>Audited history of bank &amp; mobile-wallet statement sign-offs</p>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>DATE</th><th>ACCOUNT</th><th>STMT BAL</th><th>ADJUSTED ({cur})</th><th>POSTED GL ({cur})</th><th>DIFF ({cur})</th><th>STATUS</th>{isOwner && <th>ACTION</th>}</tr>
                </thead>
                <tbody>
                  {reconciliations.map((rec) => {
                    const a = accountMap.get(rec.account_id);
                    const diff = Number(rec.difference || 0);
                    return (
                      <tr key={rec.id}>
                        <td>{rec.statement_date}</td>
                        <td><strong>{a ? `${a.account_code} · ${a.account_name}` : rec.account_id}</strong>{rec.reference_note && <small>{rec.reference_note}</small>}</td>
                        <td>{rec.statement_currency} {fmtMoney(Number(rec.statement_balance || 0), prec)}</td>
                        <td>{fmtMoney(Number(rec.adjusted_statement_reporting || 0), prec)}</td>
                        <td>{fmtMoney(Number(rec.ledger_balance_reporting || 0), prec)}</td>
                        <td><strong style={{ color: Math.abs(diff) < 0.005 ? "#b5d8c8" : "#eab1b1" }}>{fmtMoney(diff, prec)}</strong></td>
                        <td><span className={`badge ${rec.status === "reconciled" ? "" : "amber"}`}>{rec.status}</span></td>
                        {isOwner && (
                          <td>
                            {rec.status === "draft" && Math.abs(diff) < 0.005 ? (
                              <button type="button" className="exec-button primary" style={{ padding: "4px 9px", fontSize: 10 }} disabled={busy} onClick={() => void approveReconciliation(rec.id)}>
                                <Check size={12} /> Approve
                              </button>
                            ) : (
                              <span className="quiet-note">{rec.status === "reconciled" ? "Locked" : "Resolve diff"}</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {!reconciliations.length && (
                    <tr><td colSpan={isOwner ? 8 : 7}><div className="empty-state" style={{ padding: "22px 10px" }}><h3>No reconciliations saved yet</h3><p>Submit your first statement check above to build a verifiable reconciliation log.</p></div></td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {modalTarget && (
        <SubledgerJournalModal
          target={modalTarget}
          accounts={accounts}
          reportingCurrency={cur}
          precision={prec}
          defaultFxSource={String(config.fx_rate_source || "RBZ official daily interbank mid-rate").split(".")[0]}
          onClose={() => setModalTarget(null)}
          onCreated={() => {
            setModalTarget(null);
            setStatusMsg(`Draft journal created for ${modalTarget.docNo}! Go to Accounting Controls → Journal posting to Approve & Execute.`);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
