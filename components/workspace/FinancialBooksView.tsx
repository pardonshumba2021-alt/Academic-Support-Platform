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
  downloadJson,
  downloadXlsx,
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
  type CashFlowCategory,
  type JournalLineRow,
  type JournalRow,
} from "@/lib/accounting/engine";
import ModuleHeading from "./ModuleHeading";
import SubledgerJournalModal, { type SubledgerTarget } from "./SubledgerJournalModal";

export type BookViewKind = "ledger" | "balance-sheet" | "cash-flow" | "equity" | "reconciliation";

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
  payrollRuns?: Record<string, any>[];
  fixedAssets?: Record<string, any>[];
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
  payrollRuns = [],
  fixedAssets = [],
  error,
}: Props) {
  const router = useRouter();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [cfFilter, setCfFilter] = useState<"all" | CashFlowCategory>("all");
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
      kicker: "STATEMENT OF FINANCIAL POSITION (IAS 1)",
      title: "Current & Non-Current Assets, Liabilities & Equity.",
      desc: "Classified Balance Sheet separating Current and Non-Current Assets & Liabilities, working capital ratios, asset register tie-in, and Income Statement reconciliation.",
    },
    "cash-flow": {
      kicker: "STATEMENT OF CASH FLOWS (IAS 7)",
      title: "Complete visibility across every cash, bank & wallet flow.",
      desc: "Direct method summary, Indirect operating reconciliation, per-account roll-forward, internal wallet transfers, pending unposted items, and full line-by-line posted cash transactions.",
    },
    equity: {
      kicker: "STATEMENT OF CHANGES IN EQUITY (IAS 1)",
      title: "Every capital contribution, profit share, drawing & reserve.",
      desc: "Multi-column partnership equity roll-forward reconciled directly to the Income Statement net profit and Balance Sheet total equity.",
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

  function exportBalanceSheet(kind: "pdf" | "csv" | "xlsx" | "json" | "email" | "whatsapp") {
    const headers = ["Classification", "Sub-Class", "Code", "Account", `Balance (${cur})`];
    const rows: (string | number)[][] = [
      ...books.nonCurrentAssetRows.map((r) => ["Assets", "Non-Current Assets", r.code, r.name, Number(r.normalBalance.toFixed(prec))]),
      ["Assets", "Subtotal", "", "Total Non-Current Assets", Number(books.totalNonCurrentAssets.toFixed(prec))],
      ...books.currentAssetRows.map((r) => ["Assets", "Current Assets", r.code, r.name, Number(r.normalBalance.toFixed(prec))]),
      ["Assets", "Subtotal", "", "Total Current Assets", Number(books.totalCurrentAssets.toFixed(prec))],
      ["TOTAL ASSETS", "", "", "Total Assets", Number(books.totalAssets.toFixed(prec))],
      ...books.nonCurrentLiabilityRows.map((r) => ["Liabilities", "Non-Current Liabilities", r.code, r.name, Number(r.normalBalance.toFixed(prec))]),
      ["Liabilities", "Subtotal", "", "Total Non-Current Liabilities", Number(books.totalNonCurrentLiabilities.toFixed(prec))],
      ...books.currentLiabilityRows.map((r) => ["Liabilities", "Current Liabilities", r.code, r.name, Number(r.normalBalance.toFixed(prec))]),
      ["Liabilities", "Subtotal", "", "Total Current Liabilities", Number(books.totalCurrentLiabilities.toFixed(prec))],
      ["TOTAL LIABILITIES", "", "", "Total Liabilities", Number(books.totalLiabilities.toFixed(prec))],
      ...books.equityRows.map((r) => ["Equity", r.subClassification, r.code, r.name, Number(r.normalBalance.toFixed(prec))]),
      ["Equity", "Retained / Earnings", "—", "Cumulative Unclosed Net Profit / (Loss)", Number(books.cumulativeNetProfit.toFixed(prec))],
      ["TOTAL EQUITY", "", "", "Total Equity (incl. Net Profit)", Number(books.totalEquityWithEarnings.toFixed(prec))],
      ["TOTAL L + E", "", "", "Total Liabilities & Equity", Number(books.totalLiabilitiesAndEquity.toFixed(prec))],
    ];
    const pnlRows: (string | number)[][] = [
      ...books.revenueRows.map((r) => ["Revenue", r.code, r.name, Number(r.normalBalance.toFixed(prec))]),
      ...books.expenseRows.map((r) => ["Expense", r.code, r.name, Number((-r.normalBalance).toFixed(prec))]),
    ];
    const base = `asp-balance-sheet-${stamp}`;
    if (kind === "csv") downloadCsv(base, headers, rows);
    else if (kind === "json") {
      downloadJson(base, {
        report: "Statement of Financial Position (IAS 1)",
        entity: brand.name,
        asOf: asOfLabel,
        currency: cur,
        balanced: books.equationBalanced,
        variance: books.equationVariance,
        ratios: {
          workingCapital: books.workingCapital,
          currentRatio: books.currentRatio,
          debtToEquityRatio: books.debtToEquityRatio,
        },
        assets: {
          nonCurrent: books.nonCurrentAssetRows,
          totalNonCurrent: books.totalNonCurrentAssets,
          current: books.currentAssetRows,
          totalCurrent: books.totalCurrentAssets,
          total: books.totalAssets,
        },
        liabilities: {
          nonCurrent: books.nonCurrentLiabilityRows,
          totalNonCurrent: books.totalNonCurrentLiabilities,
          current: books.currentLiabilityRows,
          totalCurrent: books.totalCurrentLiabilities,
          total: books.totalLiabilities,
        },
        equity: {
          accounts: books.equityRows,
          cumulativeNetProfit: books.cumulativeNetProfit,
          total: books.totalEquityWithEarnings,
        },
      });
    } else if (kind === "xlsx") {
      downloadXlsx(base, [
        {
          name: "Balance Sheet",
          title: `${brand.name} — Statement of Financial Position (${cur})`,
          subtitle: `${asOfLabel} · IAS 1 Current & Non-Current classification`,
          headers,
          rows,
          numericColumns: [4],
        },
        {
          name: "Income Statement",
          title: `${brand.name} — Income Statement Tie-In (${cur})`,
          subtitle: periodLabel,
          headers: ["Class", "Code", "Account", `Amount (${cur})`],
          rows: pnlRows,
          totalsRow: ["", "", "Net Profit / (Loss)", Number(books.netProfitPeriod.toFixed(prec))],
          numericColumns: [3],
        },
        {
          name: "Key Ratios",
          title: "Liquidity & Solvency Summary",
          subtitle: asOfLabel,
          headers: ["Metric", `Value (${cur} / Ratio)`, "Formula"],
          rows: [
            ["Total Non-Current Assets", Number(books.totalNonCurrentAssets.toFixed(prec)), "Long-term assets (>12 months)"],
            ["Total Current Assets", Number(books.totalCurrentAssets.toFixed(prec)), "Cash, receivables & prepayments"],
            ["Total Non-Current Liabilities", Number(books.totalNonCurrentLiabilities.toFixed(prec)), "Long-term loans, leases & deferred tax"],
            ["Total Current Liabilities", Number(books.totalCurrentLiabilities.toFixed(prec)), "Payables, advances & payroll taxes"],
            ["Net Working Capital", Number(books.workingCapital.toFixed(prec)), "Current Assets − Current Liabilities"],
            ["Current Ratio", books.currentRatio !== null ? `${books.currentRatio.toFixed(2)}x` : "N/A", "Current Assets ÷ Current Liabilities"],
            ["Debt-to-Equity Ratio", books.debtToEquityRatio !== null ? `${books.debtToEquityRatio.toFixed(2)}x` : "N/A", "Total Liabilities ÷ Total Equity"],
          ],
          numericColumns: [1],
        },
      ]);
    } else if (kind === "pdf")
      openPrintableDocument({
        filename: base,
        badge: "BALANCE SHEET · IAS 1",
        title: `Statement of Financial Position (${cur})`,
        subtitle: `${asOfLabel} · Classified Current & Non-Current IFRS format`,
        documentNo: `BS-${stamp}`,
        status: books.equationBalanced ? "balanced" : "blocked",
        brand,
        meta: [
          { label: "Non-Current Assets", value: `${cur} ${fmtMoney(books.totalNonCurrentAssets, prec)}` },
          { label: "Current Assets", value: `${cur} ${fmtMoney(books.totalCurrentAssets, prec)}` },
          { label: "Non-Current Liabilities", value: `${cur} ${fmtMoney(books.totalNonCurrentLiabilities, prec)}` },
          { label: "Current Liabilities", value: `${cur} ${fmtMoney(books.totalCurrentLiabilities, prec)}` },
          { label: "Working Capital", value: `${cur} ${fmtMoney(books.workingCapital, prec)}` },
          { label: "Current Ratio", value: books.currentRatio !== null ? `${books.currentRatio.toFixed(2)}x` : "N/A" },
        ],
        highlightAmount: {
          label: "Total Assets = Total Liabilities & Equity",
          value: `${cur} ${fmtMoney(books.totalAssets, prec)}`,
          note: books.equationBalanced ? "Accounting equation verified (0.00 variance)" : `Variance: ${fmtMoney(books.equationVariance, prec)}`,
        },
        tables: [
          { caption: "Statement of Financial Position (Classified)", headers, rows, numericColumns: [4] },
          {
            caption: `Income Statement Tie-In (${periodLabel})`,
            headers: ["Class", "Code", "Account", `Amount (${cur})`],
            rows: pnlRows,
            numericColumns: [3],
            totalsRow: ["", "", "Net Profit / (Loss) for Period", fmtMoney(books.netProfitPeriod, prec)],
          },
        ],
      });
    else {
      const text = buildShareText({
        brand,
        docLabel: "Balance Sheet (IAS 1)",
        documentNo: `BS-${stamp}`,
        lines: [
          ["As Of", asOfLabel],
          ["Non-Current Assets", `${cur} ${fmtMoney(books.totalNonCurrentAssets, prec)}`],
          ["Current Assets", `${cur} ${fmtMoney(books.totalCurrentAssets, prec)}`],
          ["Total Assets", `${cur} ${fmtMoney(books.totalAssets, prec)}`],
          ["Non-Current Liabilities", `${cur} ${fmtMoney(books.totalNonCurrentLiabilities, prec)}`],
          ["Current Liabilities", `${cur} ${fmtMoney(books.totalCurrentLiabilities, prec)}`],
          ["Total Liabilities", `${cur} ${fmtMoney(books.totalLiabilities, prec)}`],
          ["Total Equity (incl. Earnings)", `${cur} ${fmtMoney(books.totalEquityWithEarnings, prec)}`],
          ["Working Capital", `${cur} ${fmtMoney(books.workingCapital, prec)}`],
          ["Equation Check", books.equationBalanced ? "A = L + E (BALANCED)" : `Variance ${fmtMoney(books.equationVariance, prec)}`],
        ],
      });
      if (kind === "email") shareViaEmail(`${brand.name} — Balance Sheet (${asOfLabel})`, text);
      else shareViaWhatsApp(text);
    }
  }

  function exportCashFlow(kind: "pdf" | "csv" | "xlsx" | "json" | "email" | "whatsapp") {
    const directHeaders = ["Activity", "Line Description", "Tx Count", `Inflows (${cur})`, `Outflows (${cur})`, `Net Flow (${cur})`];
    const directRows: (string | number)[][] = [
      ...books.cashFlowDirectLines.map((l) => [
        l.category === "fx" ? "FX EFFECT" : l.category.toUpperCase(),
        l.label,
        l.txCount,
        Number(l.inflows.toFixed(prec)),
        Number((-l.outflows).toFixed(prec)),
        Number(l.net.toFixed(prec)),
      ]),
      ["SUMMARY", "Opening Cash & Cash Equivalents", "", "", "", Number(books.openingCash.toFixed(prec))],
      ["SUMMARY", "Net Cash from Operating Activities", "", "", "", Number(books.operatingCash.toFixed(prec))],
      ["SUMMARY", "Net Cash from Investing Activities", "", "", "", Number(books.investingCash.toFixed(prec))],
      ["SUMMARY", "Net Cash from Financing Activities", "", "", "", Number(books.financingCash.toFixed(prec))],
      ["SUMMARY", "FX Effects on Cash & Cash Equivalents", "", "", "", Number(books.fxEffectOnCash.toFixed(prec))],
      ["SUMMARY", "Net Increase / (Decrease) in Cash", "", Number(books.totalCashInflows.toFixed(prec)), Number((-books.totalCashOutflows).toFixed(prec)), Number(books.netCashChangePeriod.toFixed(prec))],
      ["CLOSING", "Closing Cash & Cash Equivalents", "", "", "", Number(books.closingCashComputed.toFixed(prec))],
    ];

    const indirectHeaders = ["Section", "Reconciliation Item", `Amount (${cur})`];
    const indirectRows: (string | number)[][] = books.cashFlowIndirectRows.map((r) => [
      r.section.replace(/_/g, " ").toUpperCase(),
      r.label,
      Number(r.amount.toFixed(prec)),
    ]);

    const acctHeaders = ["Code", "Cash / Bank / Wallet", `Opening (${cur})`, `Inflows (${cur})`, `Outflows (${cur})`, `Int. In (${cur})`, `Int. Out (${cur})`, `Net Change (${cur})`, `Closing (${cur})`];
    const acctRows: (string | number)[][] = books.cashAccountBreakdown.map((a) => [
      a.code,
      a.name,
      Number(a.opening.toFixed(prec)),
      Number(a.externalInflows.toFixed(prec)),
      Number((-a.externalOutflows).toFixed(prec)),
      Number(a.internalIn.toFixed(prec)),
      Number((-a.internalOut).toFixed(prec)),
      Number(a.netChange.toFixed(prec)),
      Number(a.closing.toFixed(prec)),
    ]);

    const txHeaders = ["Activity", "Sub-Category", "Date", "Journal", "Source", "Description", "Cash / Wallet Account", "Counterparty", "Orig. Ccy", "Orig. Amt", "FX Rate", `Net Flow (${cur})`];
    const txRows: (string | number)[][] = books.cashFlowItems.map((x) => [
      x.category.toUpperCase(),
      x.subCategory,
      x.entryDate,
      x.journalNo,
      x.sourceEntity || "manual",
      x.description,
      x.cashAccount,
      x.counterparty,
      x.currency,
      Number(x.txAmount.toFixed(prec)),
      x.fxLabel || "—",
      Number(x.amount.toFixed(prec)),
    ]);

    const base = `asp-cash-flow-${stamp}`;
    if (kind === "csv") downloadCsv(base, txHeaders, txRows);
    else if (kind === "json") {
      downloadJson(base, {
        report: "Statement of Cash Flows (IAS 7 — Full)",
        entity: brand.name,
        period: periodLabel,
        currency: cur,
        openingCash: books.openingCash,
        operatingCash: books.operatingCash,
        investingCash: books.investingCash,
        financingCash: books.financingCash,
        fxEffectOnCash: books.fxEffectOnCash,
        totalInflows: books.totalCashInflows,
        totalOutflows: books.totalCashOutflows,
        netChange: books.netCashChangePeriod,
        closingCash: books.closingCashComputed,
        balanceSheetCash: books.totalCashBalance,
        variance: books.cashFlowVariance,
        directSummary: books.cashFlowDirectLines,
        indirectReconciliation: books.cashFlowIndirectRows,
        indirectOperatingCash: books.indirectOperatingCash,
        cashAccounts: books.cashAccountBreakdown,
        internalTransfers: books.internalTransfers,
        transactions: books.cashFlowItems,
      });
    } else if (kind === "xlsx") {
      downloadXlsx(base, [
        {
          name: "Direct Summary",
          title: `${brand.name} — Statement of Cash Flows (Direct Method · ${cur})`,
          subtitle: `${periodLabel} · IAS 7`,
          headers: directHeaders,
          rows: directRows,
          numericColumns: [2, 3, 4, 5],
        },
        {
          name: "Indirect Reconciliation",
          title: "Indirect Method Operating Cash Flow Reconciliation (IAS 7.18b)",
          subtitle: periodLabel,
          headers: indirectHeaders,
          rows: indirectRows,
          totalsRow: ["TOTAL", "Reconciled Operating Cash Flow", Number(books.indirectOperatingCash.toFixed(prec))],
          numericColumns: [2],
        },
        {
          name: "Cash Accounts",
          title: "Cash & Cash Equivalents Account-by-Account Breakdown",
          subtitle: periodLabel,
          headers: acctHeaders,
          rows: acctRows,
          totalsRow: [
            "",
            "TOTAL CASH & EQUIVALENTS",
            Number(books.openingCash.toFixed(prec)),
            Number(books.totalCashInflows.toFixed(prec)),
            Number((-books.totalCashOutflows).toFixed(prec)),
            "",
            "",
            Number(books.netCashChangePeriod.toFixed(prec)),
            Number(books.totalCashBalance.toFixed(prec)),
          ],
          numericColumns: [2, 3, 4, 5, 6, 7, 8],
        },
        {
          name: "Internal Transfers",
          title: "Internal Bank & Mobile-Money Transfers (Net Effect = 0.00)",
          subtitle: periodLabel,
          headers: ["Date", "Journal", "Description", "From Account", "To Account", "Currency", `Amount (${cur})`],
          rows: books.internalTransfers.map((t) => [t.entryDate, t.journalNo, t.description, t.fromAccounts, t.toAccounts, t.currency, Number(t.amount.toFixed(prec))]),
          numericColumns: [6],
        },
        {
          name: "All Cash Transactions",
          title: "Complete Posted Cash & Wallet Transaction Schedule",
          subtitle: periodLabel,
          headers: txHeaders,
          rows: txRows,
          totalsRow: ["", "", "", "", "", "", "", "", "", "", "Net Cash Change", Number(books.netCashChangePeriod.toFixed(prec))],
          numericColumns: [9, 11],
        },
      ]);
    } else if (kind === "pdf")
      openPrintableDocument({
        filename: base,
        badge: "CASH FLOW · IAS 7",
        title: `Statement of Cash Flows — Full Schedule (${cur})`,
        subtitle: `${periodLabel} · Direct + Indirect + Wallet Roll-Forward + All Transactions`,
        documentNo: `CF-${stamp}`,
        status: books.cashFlowBalanced ? "balanced" : "blocked",
        brand,
        meta: [
          { label: "Opening Cash", value: `${cur} ${fmtMoney(books.openingCash, prec)}` },
          { label: "Operating Activities", value: `${cur} ${fmtMoney(books.operatingCash, prec)}` },
          { label: "Investing Activities", value: `${cur} ${fmtMoney(books.investingCash, prec)}` },
          { label: "Financing Activities", value: `${cur} ${fmtMoney(books.financingCash, prec)}` },
          { label: "FX Effects on Cash", value: `${cur} ${fmtMoney(books.fxEffectOnCash, prec)}` },
          { label: "Total In / Out", value: `+${fmtMoney(books.totalCashInflows, prec)} / -${fmtMoney(books.totalCashOutflows, prec)}` },
        ],
        highlightAmount: {
          label: "Closing Cash & Cash Equivalents",
          value: `${cur} ${fmtMoney(books.closingCashComputed, prec)}`,
          note: books.cashFlowBalanced
            ? `Matches Balance Sheet Cash (${cur} ${fmtMoney(books.totalCashBalance, prec)}) — 0.00 variance`
            : `Variance vs Balance Sheet: ${fmtMoney(books.cashFlowVariance, prec)}`,
        },
        tables: [
          { caption: "1. Direct Method Summary (IAS 7)", headers: directHeaders, rows: directRows, numericColumns: [2, 3, 4, 5] },
          { caption: "2. Indirect Operating Cash Flow Reconciliation", headers: indirectHeaders, rows: indirectRows, numericColumns: [2], totalsRow: ["TOTAL", "Reconciled Operating Cash Flow", fmtMoney(books.indirectOperatingCash, prec)] },
          { caption: "3. Account-by-Account Cash & Wallet Roll-Forward", headers: acctHeaders, rows: acctRows, numericColumns: [2, 3, 4, 5, 6, 7, 8] },
          {
            caption: `4. Internal Bank / Wallet Transfers (${books.internalTransfers.length} · Net Effect 0.00)`,
            headers: ["Date", "Journal", "Description", "From", "To", `Amount (${cur})`],
            rows: books.internalTransfers.map((t) => [t.entryDate, t.journalNo, t.description, t.fromAccounts, t.toAccounts, Number(t.amount.toFixed(prec))]),
            numericColumns: [5],
          },
          {
            caption: `5. All Posted Cash & Wallet Transactions (${books.cashFlowItems.length})`,
            headers: ["Activity", "Date", "Journal", "Description", "Cash / Wallet", "Counterparty", `Net Flow (${cur})`],
            rows: books.cashFlowItems.map((x) => [x.category.toUpperCase(), x.entryDate, x.journalNo, `${x.description} [${x.subCategory}]`, x.cashAccount, x.counterparty, Number(x.amount.toFixed(prec))]),
            numericColumns: [6],
            totalsRow: ["", "", "", "", "", "Net Cash Change", fmtMoney(books.netCashChangePeriod, prec)],
          },
        ],
      });
    else {
      const text = buildShareText({
        brand,
        docLabel: "Cash Flow Statement (IAS 7)",
        documentNo: `CF-${stamp}`,
        lines: [
          ["Period", periodLabel],
          ["Opening Cash", `${cur} ${fmtMoney(books.openingCash, prec)}`],
          ["Total Inflows", `${cur} ${fmtMoney(books.totalCashInflows, prec)}`],
          ["Total Outflows", `${cur} ${fmtMoney(books.totalCashOutflows, prec)}`],
          ["Operating", `${cur} ${fmtMoney(books.operatingCash, prec)}`],
          ["Investing", `${cur} ${fmtMoney(books.investingCash, prec)}`],
          ["Financing", `${cur} ${fmtMoney(books.financingCash, prec)}`],
          ["FX Effect", `${cur} ${fmtMoney(books.fxEffectOnCash, prec)}`],
          ["Closing Cash", `${cur} ${fmtMoney(books.closingCashComputed, prec)}`],
          ["Tie-Out to Balance Sheet", books.cashFlowBalanced ? "EXACT MATCH" : `Variance ${fmtMoney(books.cashFlowVariance, prec)}`],
        ],
      });
      if (kind === "email") shareViaEmail(`${brand.name} — Cash Flow Statement (${periodLabel})`, text);
      else shareViaWhatsApp(text);
    }
  }

  function exportEquityStatement(kind: "pdf" | "csv" | "xlsx" | "json" | "email" | "whatsapp") {
    const matrixHeaders = [
      "Movement / Balance",
      `Partner Capital (${cur})`,
      `Partner Current (${cur})`,
      `Partner Drawings (${cur})`,
      `Retained & Unclosed (${cur})`,
      `Reserves / OCI (${cur})`,
      `Total Equity (${cur})`,
    ];
    const matrixRows: (string | number)[][] = books.equityRollForward.map((r) => [
      r.label,
      Number(r.partnerCapital.toFixed(prec)),
      Number(r.partnerCurrent.toFixed(prec)),
      Number(r.partnerDrawings.toFixed(prec)),
      Number(r.retainedEarnings.toFixed(prec)),
      Number(r.otherReserves.toFixed(prec)),
      Number(r.total.toFixed(prec)),
    ]);
    const acctHeaders = ["Code", "Equity Account", "Component", `Opening (${cur})`, `Additions / Cr (${cur})`, `Reductions / Dr (${cur})`, `Net Change (${cur})`, `Closing (${cur})`];
    const acctRows: (string | number)[][] = [
      ...books.equityAccountRollForward.map((a) => [
        a.code,
        a.name,
        a.bucket.replace(/_/g, " "),
        Number(a.opening.toFixed(prec)),
        Number(a.additions.toFixed(prec)),
        Number((-a.reductions).toFixed(prec)),
        Number(a.netChange.toFixed(prec)),
        Number(a.closing.toFixed(prec)),
      ]),
      [
        "—",
        "Unclosed Earnings (Income Statement)",
        "retained earnings",
        Number(books.priorUnclosedEarnings.toFixed(prec)),
        Number(Math.max(0, books.netProfitPeriod).toFixed(prec)),
        Number(Math.min(0, books.netProfitPeriod).toFixed(prec)),
        Number(books.netProfitPeriod.toFixed(prec)),
        Number(books.cumulativeNetProfit.toFixed(prec)),
      ],
    ];
    const txHeaders = ["Date", "Journal", "Code", "Account", "Narration", "Memo", `Debit (${cur})`, `Credit (${cur})`, `Equity Impact (${cur})`];
    const txRows: (string | number)[][] = books.equityTransactions.map((t) => [
      t.entryDate,
      t.journalNo,
      t.accountCode,
      t.accountName,
      t.narration,
      t.memo,
      Number(t.debit.toFixed(prec)),
      Number(t.credit.toFixed(prec)),
      Number(t.equityImpact.toFixed(prec)),
    ]);

    const base = `asp-changes-in-equity-${stamp}`;
    if (kind === "csv") downloadCsv(base, matrixHeaders, matrixRows);
    else if (kind === "json") {
      downloadJson(base, {
        report: "Statement of Changes in Equity (IAS 1)",
        entity: brand.name,
        period: periodLabel,
        currency: cur,
        openingEquity: books.openingEquityTotal,
        netProfitPeriod: books.netProfitPeriod,
        closingEquity: books.closingEquityTotal,
        balanceSheetEquity: books.totalEquityWithEarnings,
        balanced: books.equityBalanced,
        variance: books.equityVariance,
        rollForward: books.equityRollForward,
        accounts: books.equityAccountRollForward,
        transactions: books.equityTransactions,
      });
    } else if (kind === "xlsx") {
      downloadXlsx(base, [
        {
          name: "Changes in Equity",
          title: `${brand.name} — Statement of Changes in Equity (${cur})`,
          subtitle: `${periodLabel} · IAS 1.106`,
          headers: matrixHeaders,
          rows: matrixRows,
          numericColumns: [1, 2, 3, 4, 5, 6],
        },
        {
          name: "Per-Account Summary",
          title: "Individual Partner & Equity Account Roll-Forward",
          subtitle: periodLabel,
          headers: acctHeaders,
          rows: acctRows,
          totalsRow: ["", "TOTAL EQUITY", "", Number(books.openingEquityTotal.toFixed(prec)), "", "", Number((books.closingEquityTotal - books.openingEquityTotal).toFixed(prec)), Number(books.closingEquityTotal.toFixed(prec))],
          numericColumns: [3, 4, 5, 6, 7],
        },
        {
          name: "Equity Journal Lines",
          title: "Posted Equity Transactions",
          subtitle: periodLabel,
          headers: txHeaders,
          rows: txRows,
          numericColumns: [6, 7, 8],
        },
      ]);
    } else if (kind === "pdf") {
      openPrintableDocument({
        filename: base,
        badge: "EQUITY STATEMENT · IAS 1",
        title: `Statement of Changes in Equity (${cur})`,
        subtitle: `${periodLabel} · Reconciled to Income Statement & Balance Sheet`,
        documentNo: `EQ-${stamp}`,
        status: books.equityBalanced ? "balanced" : "blocked",
        brand,
        meta: [
          { label: "Opening Equity", value: `${cur} ${fmtMoney(books.openingEquityTotal, prec)}` },
          { label: "Period Net Profit / (Loss)", value: `${cur} ${fmtMoney(books.netProfitPeriod, prec)}` },
          { label: "Balance Sheet Equity", value: `${cur} ${fmtMoney(books.totalEquityWithEarnings, prec)}` },
          { label: "Reconciliation Variance", value: `${cur} ${fmtMoney(books.equityVariance, prec)}` },
        ],
        highlightAmount: {
          label: "Closing Total Partnership Equity",
          value: `${cur} ${fmtMoney(books.closingEquityTotal, prec)}`,
          note: books.equityBalanced
            ? "Reconciled exactly to Statement of Financial Position (0.00 variance)"
            : `Variance vs Balance Sheet: ${fmtMoney(books.equityVariance, prec)}`,
        },
        tables: [
          { caption: "1. Multi-Column Equity Roll-Forward (IAS 1.106)", headers: matrixHeaders, rows: matrixRows, numericColumns: [1, 2, 3, 4, 5, 6] },
          { caption: "2. Per-Account Partner & Reserve Summary", headers: acctHeaders, rows: acctRows, numericColumns: [3, 4, 5, 6, 7] },
          { caption: `3. Posted Equity Journal Movements (${books.equityTransactions.length})`, headers: txHeaders, rows: txRows, numericColumns: [6, 7, 8] },
        ],
      });
    } else {
      const text = buildShareText({
        brand,
        docLabel: "Statement of Changes in Equity",
        documentNo: `EQ-${stamp}`,
        lines: [
          ["Period", periodLabel],
          ["Opening Equity", `${cur} ${fmtMoney(books.openingEquityTotal, prec)}`],
          ["Net Profit / (Loss)", `${cur} ${fmtMoney(books.netProfitPeriod, prec)}`],
          ["Closing Equity", `${cur} ${fmtMoney(books.closingEquityTotal, prec)}`],
          ["BS Tie-Out", books.equityBalanced ? "EXACT MATCH (0.00 variance)" : `Variance ${fmtMoney(books.equityVariance, prec)}`],
        ],
      });
      if (kind === "email") shareViaEmail(`${brand.name} — Statement of Changes in Equity (${periodLabel})`, text);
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
              ["ledger", "/finance/ledger", "General Ledger & TB"],
              ["balance-sheet", "/finance/balance-sheet", "Balance Sheet & P&L"],
              ["cash-flow", "/finance/cash-flow", "Cash Flow (IAS 7)"],
              ["equity", "/finance/equity", "Changes in Equity"],
              ["reconciliation", "/finance/reconciliation", "Reconciliation"],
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
            {(view === "cash-flow" || view === "balance-sheet" || view === "equity") && (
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
      {view === "balance-sheet" && (() => {
        const activeAssets = fixedAssets.filter((a) => !["disposed", "written_off"].includes(String(a.status || "")));
        const regNcNbv = activeAssets
          .filter((a) => a.balance_class !== "current")
          .reduce((s, a) => s + Math.max(0, Number(a.reporting_cost || 0) - Number(a.accumulated_depreciation || 0)), 0);
        const regCurVal = activeAssets
          .filter((a) => a.balance_class === "current")
          .reduce((s, a) => s + Math.max(0, Number(a.reporting_cost || 0) - Number(a.accumulated_depreciation || 0)), 0);
        return (
        <div style={{ display: "grid", gap: 18 }}>
          <div className="stat-grid">
            {[
              {
                label: "Total Assets",
                value: `${cur} ${fmtMoney(books.totalAssets, prec)}`,
                note: `Non-current ${fmtMoney(books.totalNonCurrentAssets, prec)} · Current ${fmtMoney(books.totalCurrentAssets, prec)}`,
              },
              {
                label: "Total Liabilities",
                value: `${cur} ${fmtMoney(books.totalLiabilities, prec)}`,
                note: `Non-current ${fmtMoney(books.totalNonCurrentLiabilities, prec)} · Current ${fmtMoney(books.totalCurrentLiabilities, prec)}`,
              },
              {
                label: "Partnership Equity + Earnings",
                value: `${cur} ${fmtMoney(books.totalEquityWithEarnings, prec)}`,
                note: `Capital/Current ${fmtMoney(books.totalEquityAccounts, prec)} · Net Profit ${fmtMoney(books.cumulativeNetProfit, prec)}`,
              },
              {
                label: "Working Capital",
                value: `${cur} ${fmtMoney(books.workingCapital, prec)}`,
                note: `Current Ratio: ${books.currentRatio !== null ? `${books.currentRatio.toFixed(2)}x` : "N/A"} · D/E: ${books.debtToEquityRatio !== null ? `${books.debtToEquityRatio.toFixed(2)}x` : "N/A"}`,
              },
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
                <h2>Statement of Financial Position — Classified (IAS 1 · {cur})</h2>
                <p>
                  {asOfLabel} · Explicit Current vs Non-Current separation for both Assets &amp; Liabilities · Contra accounts netted inside their class
                </p>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="exec-button ghost" onClick={() => exportBalanceSheet("pdf")}><Printer size={12} /> PDF</button>
                <button type="button" className="exec-button ghost" onClick={() => exportBalanceSheet("xlsx")}><FileSpreadsheet size={12} /> Excel (.xlsx)</button>
                <button type="button" className="exec-button ghost" onClick={() => exportBalanceSheet("csv")}><Download size={12} /> CSV</button>
                <button type="button" className="exec-button ghost" onClick={() => exportBalanceSheet("json")}><Download size={12} /> JSON</button>
                <button type="button" className="exec-button ghost" onClick={() => exportBalanceSheet("email")}><Mail size={12} /> Email</button>
                <button type="button" className="exec-button ghost" onClick={() => exportBalanceSheet("whatsapp")}><MessageCircle size={12} /> WhatsApp</button>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>SECTION</th><th>CODE</th><th>ACCOUNT</th><th>NOTE / STATUS</th><th>BALANCE ({cur})</th></tr>
                </thead>
                <tbody>
                  {/* ASSETS */}
                  <tr style={{ background: "#0f2230" }}>
                    <td colSpan={5}><strong style={{ letterSpacing: "0.08em", fontSize: 11, color: "#9dd8c6" }}>ASSETS</strong></td>
                  </tr>
                  <tr style={{ background: "#11192340" }}>
                    <td colSpan={5}><strong style={{ fontSize: 12 }}>Non-Current Assets (&gt; 12 months · IAS 1.66)</strong></td>
                  </tr>
                  {books.nonCurrentAssetRows.map((r) => (
                    <tr key={r.id}>
                      <td><span className="badge blue">Non-Current</span></td>
                      <td className="table-id">{r.code}</td>
                      <td>{r.name}</td>
                      <td>{r.isContra ? "Contra-asset (deducted)" : "Long-term / Fixed asset"}</td>
                      <td>{r.normalBalance < 0 ? `(${fmtMoney(Math.abs(r.normalBalance), prec)})` : fmtMoney(r.normalBalance, prec)}</td>
                    </tr>
                  ))}
                  {!books.nonCurrentAssetRows.length && (
                    <tr><td colSpan={5} style={{ color: "#8b98a9", fontSize: 12 }}>No posted Non-Current Asset balances yet.</td></tr>
                  )}
                  <tr style={{ background: "#11192380" }}>
                    <td colSpan={4}><strong>Total Non-Current Assets</strong></td>
                    <td><strong>{fmtMoney(books.totalNonCurrentAssets, prec)}</strong></td>
                  </tr>

                  <tr style={{ background: "#11192340" }}>
                    <td colSpan={5}><strong style={{ fontSize: 12 }}>Current Assets (within 12 months · IAS 1.66)</strong></td>
                  </tr>
                  {books.currentAssetRows.map((r) => (
                    <tr key={r.id}>
                      <td><span className="badge">Current</span></td>
                      <td className="table-id">{r.code}</td>
                      <td>{r.name}</td>
                      <td>{r.isCash ? "Cash & Cash Equivalent" : r.isContra ? "Contra-asset (deducted)" : "Short-term asset"}</td>
                      <td>{r.normalBalance < 0 ? `(${fmtMoney(Math.abs(r.normalBalance), prec)})` : fmtMoney(r.normalBalance, prec)}</td>
                    </tr>
                  ))}
                  {!books.currentAssetRows.length && (
                    <tr><td colSpan={5} style={{ color: "#8b98a9", fontSize: 12 }}>No posted Current Asset balances yet.</td></tr>
                  )}
                  <tr style={{ background: "#11192380" }}>
                    <td colSpan={4}><strong>Total Current Assets</strong></td>
                    <td><strong>{fmtMoney(books.totalCurrentAssets, prec)}</strong></td>
                  </tr>
                  <tr style={{ background: "#182834" }}>
                    <td colSpan={4}><strong>TOTAL ASSETS</strong></td>
                    <td><strong>{cur} {fmtMoney(books.totalAssets, prec)}</strong></td>
                  </tr>

                  {/* LIABILITIES */}
                  <tr style={{ background: "#0f2230" }}>
                    <td colSpan={5}><strong style={{ letterSpacing: "0.08em", fontSize: 11, color: "#eab1b1" }}>LIABILITIES</strong></td>
                  </tr>
                  <tr style={{ background: "#11192340" }}>
                    <td colSpan={5}><strong style={{ fontSize: 12 }}>Non-Current Liabilities (due &gt; 12 months · IAS 1.69)</strong></td>
                  </tr>
                  {books.nonCurrentLiabilityRows.map((r) => (
                    <tr key={r.id}>
                      <td><span className="badge amber">Non-Current</span></td>
                      <td className="table-id">{r.code}</td>
                      <td>{r.name}</td>
                      <td>Long-term obligation</td>
                      <td>{fmtMoney(r.normalBalance, prec)}</td>
                    </tr>
                  ))}
                  {!books.nonCurrentLiabilityRows.length && (
                    <tr><td colSpan={5} style={{ color: "#8b98a9", fontSize: 12 }}>No posted Non-Current Liability balances yet (e.g. long-term partner loans, bank loans, leases).</td></tr>
                  )}
                  <tr style={{ background: "#11192380" }}>
                    <td colSpan={4}><strong>Total Non-Current Liabilities</strong></td>
                    <td><strong>{fmtMoney(books.totalNonCurrentLiabilities, prec)}</strong></td>
                  </tr>

                  <tr style={{ background: "#11192340" }}>
                    <td colSpan={5}><strong style={{ fontSize: 12 }}>Current Liabilities (due within 12 months · IAS 1.69)</strong></td>
                  </tr>
                  {books.currentLiabilityRows.map((r) => (
                    <tr key={r.id}>
                      <td><span className="badge neutral">Current</span></td>
                      <td className="table-id">{r.code}</td>
                      <td>{r.name}</td>
                      <td>Short-term / statutory / advance</td>
                      <td>{fmtMoney(r.normalBalance, prec)}</td>
                    </tr>
                  ))}
                  {!books.currentLiabilityRows.length && (
                    <tr><td colSpan={5} style={{ color: "#8b98a9", fontSize: 12 }}>No posted Current Liability balances yet (e.g. payables, customer advances, PAYE/NSSA, net salaries payable).</td></tr>
                  )}
                  <tr style={{ background: "#11192380" }}>
                    <td colSpan={4}><strong>Total Current Liabilities</strong></td>
                    <td><strong>{fmtMoney(books.totalCurrentLiabilities, prec)}</strong></td>
                  </tr>
                  <tr style={{ background: "#152330" }}>
                    <td colSpan={4}><strong>TOTAL LIABILITIES</strong></td>
                    <td><strong>{cur} {fmtMoney(books.totalLiabilities, prec)}</strong></td>
                  </tr>

                  {/* EQUITY */}
                  <tr style={{ background: "#0f2230" }}>
                    <td colSpan={5}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <strong style={{ letterSpacing: "0.08em", fontSize: 11, color: "#c3d4f7" }}>PARTNERSHIP / OWNER EQUITY</strong>
                        <Link href="/finance/equity" style={{ fontSize: 11, color: "#9dd8c6", textDecoration: "underline" }}>
                          Open Statement of Changes in Equity →
                        </Link>
                      </div>
                    </td>
                  </tr>
                  {books.equityRows.map((r) => (
                    <tr key={r.id}>
                      <td><span className="badge blue">{r.subClassification}</span></td>
                      <td className="table-id">{r.code}</td>
                      <td>{r.name}</td>
                      <td>{r.isContra ? "Contra-equity (drawings)" : "Equity account"}</td>
                      <td>{r.normalBalance < 0 ? `(${fmtMoney(Math.abs(r.normalBalance), prec)})` : fmtMoney(r.normalBalance, prec)}</td>
                    </tr>
                  ))}
                  {fromDate && Math.abs(books.priorUnclosedEarnings) >= 0.005 && (
                    <tr>
                      <td><span className="badge neutral">Retained</span></td>
                      <td className="table-id">—</td>
                      <td>Prior-period unclosed earnings (before {fromDate})</td>
                      <td>Carried forward</td>
                      <td>{fmtMoney(books.priorUnclosedEarnings, prec)}</td>
                    </tr>
                  )}
                  <tr>
                    <td><span className="badge neutral">Current Earnings</span></td>
                    <td className="table-id">—</td>
                    <td>{fromDate ? `Period Net Profit / (Loss) (${periodLabel})` : "Current Unclosed Net Profit / (Loss)"}</td>
                    <td>From Income Statement</td>
                    <td>{books.netProfitPeriod < 0 ? `(${fmtMoney(Math.abs(books.netProfitPeriod), prec)})` : fmtMoney(books.netProfitPeriod, prec)}</td>
                  </tr>
                  <tr style={{ background: "#11192380" }}>
                    <td colSpan={4}><strong>TOTAL EQUITY (incl. Unclosed Earnings)</strong></td>
                    <td><strong>{cur} {fmtMoney(books.totalEquityWithEarnings, prec)}</strong></td>
                  </tr>
                  <tr style={{ background: "#182834" }}>
                    <td colSpan={4}>
                      <strong>TOTAL LIABILITIES &amp; EQUITY</strong>{" "}
                      <span style={{ fontSize: 11, marginLeft: 8, color: books.equationBalanced ? "#9dd8c6" : "#eab1b1" }}>
                        {books.equationBalanced ? "✓ A = L + E (0.00 variance)" : `⚠ Variance: ${fmtMoney(books.equationVariance, prec)}`}
                      </span>
                    </td>
                    <td><strong>{cur} {fmtMoney(books.totalLiabilitiesAndEquity, prec)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="panel-body" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, borderTop: "1px solid #1e2d3b", fontSize: 12 }}>
              <span>
                <strong>Sub-ledger cross-check — Asset Register:</strong> {activeAssets.length} active item(s) · Non-Current NBV{" "}
                <strong>{cur} {fmtMoney(regNcNbv, prec)}</strong> · Current items{" "}
                <strong>{cur} {fmtMoney(regCurVal, prec)}</strong>
              </span>
              <div style={{ display: "flex", gap: 12 }}>
                <Link href="/finance/assets" style={{ color: "#9dd8c6", textDecoration: "underline" }}>Manage Asset Register →</Link>
                <Link href="/finance/accounting" style={{ color: "#9dd8c6", textDecoration: "underline" }}>Edit Account Current/Non-Current Class →</Link>
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Income Statement Tie-In (Profit &amp; Loss · {cur})</h2>
                <p>{periodLabel} · Feeds directly into Partnership Equity &amp; Statement of Changes in Equity</p>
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
        );
      })()}

      {/* ===================== VIEW 3: COMPLETE CASH FLOW STATEMENT (IAS 7) ===================== */}
      {view === "cash-flow" && (() => {
        const filteredCfItems = cfFilter === "all"
          ? books.cashFlowItems
          : books.cashFlowItems.filter((x) => x.category === cfFilter);
        const pendingReceipts = receipts.filter((r) => {
          if (r.status !== "verified") return false;
          const j = r.journal_id ? journalMap.get(r.journal_id) : undefined;
          return !j || j.status !== "posted";
        });
        const pendingExpenses = expenses.filter((e) => {
          if (!["approved", "paid"].includes(String(e.status || ""))) return false;
          const j = e.journal_id ? journalMap.get(e.journal_id) : undefined;
          return !j || j.status !== "posted";
        });
        const pendingPayroll = payrollRuns.filter((p) => {
          if (!["draft", "reviewed", "approved", "posted"].includes(String(p.status || ""))) return false;
          const j = p.payment_journal_id ? journalMap.get(p.payment_journal_id) : undefined;
          return !j || j.status !== "posted";
        });
        const totalPendingCount = pendingReceipts.length + pendingExpenses.length + pendingPayroll.length;
        const groupedDirect: { key: CashFlowCategory; title: string; total: number }[] = [
          { key: "operating", title: "A. Cash Flows from Operating Activities", total: books.operatingCash },
          { key: "investing", title: "B. Cash Flows from Investing Activities", total: books.investingCash },
          { key: "financing", title: "C. Cash Flows from Financing Activities", total: books.financingCash },
          { key: "fx", title: "D. Effect of Exchange Rate Changes on Cash (IAS 7.28)", total: books.fxEffectOnCash },
        ];
        return (
        <div style={{ display: "grid", gap: 18 }}>
          <div className="stat-grid">
            {[
              { label: "Opening Cash", value: `${cur} ${fmtMoney(books.openingCash, prec)}`, note: fromDate ? `Prior to ${fromDate}` : "At inception" },
              { label: "Gross Inflows", value: `+${cur} ${fmtMoney(books.totalCashInflows, prec)}`, note: `${books.cashFlowItems.filter((x) => x.amount > 0).length} inflow journal(s)` },
              { label: "Gross Outflows", value: `-${cur} ${fmtMoney(books.totalCashOutflows, prec)}`, note: `${books.cashFlowItems.filter((x) => x.amount < 0).length} outflow journal(s)` },
              { label: "Operating Activities", value: `${cur} ${fmtMoney(books.operatingCash, prec)}`, note: "Receipts, payroll, taxes & expenses" },
              { label: "Investing Activities", value: `${cur} ${fmtMoney(books.investingCash, prec)}`, note: "Assets, IT equipment & disposals" },
              { label: "Financing Activities", value: `${cur} ${fmtMoney(books.financingCash, prec)}`, note: "Capital, drawings, loans & leases" },
              { label: "FX Effect on Cash", value: `${cur} ${fmtMoney(books.fxEffectOnCash, prec)}`, note: "IAS 21 / IAS 7.28 FX gains/losses" },
              { label: "Closing Cash", value: `${cur} ${fmtMoney(books.closingCashComputed, prec)}`, note: books.cashFlowBalanced ? `✓ Matches BS (${fmtMoney(books.totalCashBalance, prec)})` : `⚠ Var ${fmtMoney(books.cashFlowVariance, prec)}` },
            ].map((k) => (
              <div className="stat-card" key={k.label}>
                <div className="stat-top"><span>{k.label}</span></div>
                <div className="stat-value" style={{ fontSize: 19, marginTop: 10 }}>{k.value}</div>
                <div className="stat-bottom">{k.note}</div>
              </div>
            ))}
          </div>

          {/* 1. Direct Method Structured Summary */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>1. Statement of Cash Flows — Direct Method Summary ({cur})</h2>
                <p>{periodLabel} · Structured IAS 7 presentation showing gross inflows, gross outflows, and net movement per line</p>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="exec-button ghost" onClick={() => exportCashFlow("pdf")}><Printer size={12} /> Full PDF</button>
                <button type="button" className="exec-button ghost" onClick={() => exportCashFlow("xlsx")}><FileSpreadsheet size={12} /> Excel (5 tabs)</button>
                <button type="button" className="exec-button ghost" onClick={() => exportCashFlow("csv")}><Download size={12} /> CSV</button>
                <button type="button" className="exec-button ghost" onClick={() => exportCashFlow("json")}><Download size={12} /> JSON</button>
                <button type="button" className="exec-button ghost" onClick={() => exportCashFlow("email")}><Mail size={12} /> Email</button>
                <button type="button" className="exec-button ghost" onClick={() => exportCashFlow("whatsapp")}><MessageCircle size={12} /> WhatsApp</button>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>IAS 7 LINE ITEM</th><th>TX COUNT</th><th>GROSS INFLOWS ({cur})</th><th>GROSS OUTFLOWS ({cur})</th><th>NET FLOW ({cur})</th></tr>
                </thead>
                <tbody>
                  <tr style={{ background: "#11192360" }}>
                    <td colSpan={4}><strong>Opening Cash &amp; Cash Equivalents ({fromDate ? `before ${fromDate}` : "at inception"})</strong></td>
                    <td><strong>{fmtMoney(books.openingCash, prec)}</strong></td>
                  </tr>
                  {groupedDirect.map((grp) => {
                    const subLines = books.cashFlowDirectLines.filter((l) => l.category === grp.key);
                    return [
                      <tr key={`h-${grp.key}`} style={{ background: "#0f2230" }}>
                        <td colSpan={5}><strong style={{ color: "#9dd8c6", fontSize: 12 }}>{grp.title}</strong></td>
                      </tr>,
                      ...(subLines.length
                        ? subLines.map((l) => (
                            <tr key={`${grp.key}-${l.label}`}>
                              <td style={{ paddingLeft: 20 }}>{l.label}</td>
                              <td>{l.txCount}</td>
                              <td style={{ color: l.inflows > 0 ? "#b5d8c8" : "#8b98a9" }}>{l.inflows > 0 ? fmtMoney(l.inflows, prec) : "—"}</td>
                              <td style={{ color: l.outflows > 0 ? "#eab1b1" : "#8b98a9" }}>{l.outflows > 0 ? `(${fmtMoney(l.outflows, prec)})` : "—"}</td>
                              <td><strong style={{ color: l.net >= 0 ? "#b5d8c8" : "#eab1b1" }}>{l.net >= 0 ? "+" : ""}{fmtMoney(l.net, prec)}</strong></td>
                            </tr>
                          ))
                        : [
                            <tr key={`empty-${grp.key}`}>
                              <td colSpan={4} style={{ paddingLeft: 20, color: "#8b98a9", fontSize: 12 }}>No posted movements in this section for {periodLabel}.</td>
                              <td style={{ color: "#8b98a9" }}>0.00</td>
                            </tr>,
                          ]),
                      <tr key={`t-${grp.key}`} style={{ background: "#11192380" }}>
                        <td colSpan={4}><strong>Net cash — {grp.title.slice(3)}</strong></td>
                        <td><strong>{fmtMoney(grp.total, prec)}</strong></td>
                      </tr>,
                    ];
                  })}
                  <tr style={{ background: "#152330" }}>
                    <td><strong>Net Increase / (Decrease) in Cash &amp; Equivalents</strong></td>
                    <td><strong>{books.cashFlowItems.length}</strong></td>
                    <td style={{ color: "#b5d8c8" }}><strong>{fmtMoney(books.totalCashInflows, prec)}</strong></td>
                    <td style={{ color: "#eab1b1" }}><strong>({fmtMoney(books.totalCashOutflows, prec)})</strong></td>
                    <td><strong>{books.netCashChangePeriod >= 0 ? "+" : ""}{fmtMoney(books.netCashChangePeriod, prec)}</strong></td>
                  </tr>
                  <tr style={{ background: "#182834" }}>
                    <td colSpan={4}>
                      <strong>CLOSING CASH &amp; CASH EQUIVALENTS</strong>{" "}
                      <span style={{ fontSize: 11, marginLeft: 8, color: books.cashFlowBalanced ? "#9dd8c6" : "#eab1b1" }}>
                        {books.cashFlowBalanced
                          ? `✓ Ties exactly to Balance Sheet Cash (${cur} ${fmtMoney(books.totalCashBalance, prec)})`
                          : `⚠ Variance vs BS: ${fmtMoney(books.cashFlowVariance, prec)}`}
                      </span>
                    </td>
                    <td><strong>{cur} {fmtMoney(books.closingCashComputed, prec)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 2. Indirect Method Reconciliation (IAS 7.18b) */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>2. Indirect Method Operating Reconciliation (IAS 7.18b · {cur})</h2>
                <p>Reconciles accrual Net Profit/(Loss) to Operating Cash Flow via non-cash items &amp; working capital movements</p>
              </div>
              <span className={`badge ${Math.abs(books.indirectVsDirectVariance) < 0.01 ? "" : "amber"}`}>
                {Math.abs(books.indirectVsDirectVariance) < 0.01
                  ? "Matches Direct Operating Flow"
                  : `Diff vs Direct: ${cur} ${fmtMoney(books.indirectVsDirectVariance, prec)}`}
              </span>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>SECTION</th><th>RECONCILIATION ITEM</th><th>AMOUNT ({cur})</th></tr>
                </thead>
                <tbody>
                  {books.cashFlowIndirectRows.map((r, i) => (
                    <tr key={`${r.label}-${i}`}>
                      <td><span className="badge neutral">{r.section.replace(/_/g, " ")}</span></td>
                      <td>{r.label}</td>
                      <td>{r.amount < 0 ? `(${fmtMoney(Math.abs(r.amount), prec)})` : fmtMoney(r.amount, prec)}</td>
                    </tr>
                  ))}
                  <tr style={{ background: "#182834" }}>
                    <td colSpan={2}><strong>Reconciled Net Cash from Operating Activities (Indirect)</strong></td>
                    <td><strong>{cur} {fmtMoney(books.indirectOperatingCash, prec)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. Account-by-Account Cash & Mobile Wallet Roll-Forward */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>3. Cash, Bank &amp; Mobile-Money Wallet Breakdown ({books.cashAccountBreakdown.length} accounts)</h2>
                <p>Opening balance, external inflows/outflows, internal transfers, and closing balance for every single cash account</p>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr>
                    <th>CODE</th>
                    <th>ACCOUNT</th>
                    <th>OPENING</th>
                    <th>INFLOWS</th>
                    <th>OUTFLOWS</th>
                    <th>INT. IN</th>
                    <th>INT. OUT</th>
                    <th>NET CHANGE</th>
                    <th>CLOSING ({cur})</th>
                  </tr>
                </thead>
                <tbody>
                  {books.cashAccountBreakdown.map((a) => (
                    <tr key={a.accountId}>
                      <td className="table-id">{a.code}</td>
                      <td><strong>{a.name}</strong></td>
                      <td>{fmtMoney(a.opening, prec)}</td>
                      <td style={{ color: a.externalInflows > 0 ? "#b5d8c8" : "#8b98a9" }}>{fmtMoney(a.externalInflows, prec)}</td>
                      <td style={{ color: a.externalOutflows > 0 ? "#eab1b1" : "#8b98a9" }}>{a.externalOutflows > 0 ? `(${fmtMoney(a.externalOutflows, prec)})` : "0.00"}</td>
                      <td>{fmtMoney(a.internalIn, prec)}</td>
                      <td>{a.internalOut > 0 ? `(${fmtMoney(a.internalOut, prec)})` : "0.00"}</td>
                      <td>{a.netChange >= 0 ? "+" : ""}{fmtMoney(a.netChange, prec)}</td>
                      <td><strong>{fmtMoney(a.closing, prec)}</strong></td>
                    </tr>
                  ))}
                  <tr style={{ background: "#182834" }}>
                    <td colSpan={2}><strong>TOTAL CASH &amp; EQUIVALENTS</strong></td>
                    <td><strong>{fmtMoney(books.openingCash, prec)}</strong></td>
                    <td><strong>{fmtMoney(books.totalCashInflows, prec)}</strong></td>
                    <td><strong>({fmtMoney(books.totalCashOutflows, prec)})</strong></td>
                    <td><strong>{fmtMoney(books.cashAccountBreakdown.reduce((s, a) => s + a.internalIn, 0), prec)}</strong></td>
                    <td><strong>({fmtMoney(books.cashAccountBreakdown.reduce((s, a) => s + a.internalOut, 0), prec)})</strong></td>
                    <td><strong>{books.netCashChangePeriod >= 0 ? "+" : ""}{fmtMoney(books.netCashChangePeriod, prec)}</strong></td>
                    <td><strong>{cur} {fmtMoney(books.totalCashBalance, prec)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. Internal Bank / Wallet Transfers */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>4. Internal Bank &amp; Wallet Transfers ({books.internalTransfers.length})</h2>
                <p>Contra movements between own cash accounts (e.g. EcoCash → POSB). Shown transparently; total cash impact is {cur} 0.00.</p>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>DATE</th><th>JOURNAL</th><th>DESCRIPTION</th><th>FROM ACCOUNT</th><th>TO ACCOUNT</th><th>AMOUNT ({cur})</th></tr>
                </thead>
                <tbody>
                  {books.internalTransfers.map((t) => (
                    <tr key={t.journalId}>
                      <td>{t.entryDate}</td>
                      <td className="table-id">{t.journalNo}</td>
                      <td>{t.description}{t.fxLabel && <small style={{ display: "block", color: "#8b98a9" }}>FX: {t.fxLabel}</small>}</td>
                      <td>{t.fromAccounts}</td>
                      <td>{t.toAccounts}</td>
                      <td>{fmtMoney(t.amount, prec)}</td>
                    </tr>
                  ))}
                  {!books.internalTransfers.length && (
                    <tr><td colSpan={6} style={{ color: "#8b98a9", fontSize: 12 }}>No internal cash/wallet transfers posted in this period.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* 5. Complete Line-by-Line Posted Cash Transactions */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>5. Complete Posted Cash &amp; Wallet Transactions ({filteredCfItems.length} of {books.cashFlowItems.length})</h2>
                <p>Every posted journal entry affecting cash, bank, or mobile-money wallets, with original currency &amp; IAS 21 FX rate</p>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {(["all", "operating", "investing", "financing", "fx"] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`exec-button ${cfFilter === cat ? "" : "ghost"}`}
                    style={{ padding: "5px 10px", fontSize: 11 }}
                    onClick={() => setCfFilter(cat)}
                  >
                    {cat === "all" ? "All" : cat === "fx" ? "FX" : cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>ACTIVITY</th><th>DATE</th><th>JOURNAL</th><th>DESCRIPTION &amp; LINE</th><th>CASH / WALLET</th><th>COUNTERPARTY</th><th>ORIG. CCY</th><th>NET FLOW ({cur})</th></tr>
                </thead>
                <tbody>
                  {filteredCfItems.map((x, i) => (
                    <tr key={`${x.journalNo}-${i}`}>
                      <td><span className="badge blue">{x.category}</span></td>
                      <td>{x.entryDate}</td>
                      <td className="table-id">{x.journalNo}</td>
                      <td style={{ whiteSpace: "normal", minWidth: 190 }}>
                        <strong>{x.description}</strong>
                        <small style={{ display: "block", color: "#8b98a9" }}>
                          {x.subCategory}{x.sourceEntity ? ` · source: ${x.sourceEntity}` : ""}{x.fxLabel ? ` · FX: ${x.fxLabel}` : ""}
                        </small>
                      </td>
                      <td>{x.cashAccount}</td>
                      <td>{x.counterparty}</td>
                      <td>{x.currency} {fmtMoney(Math.abs(x.txAmount), prec)}</td>
                      <td><strong style={{ color: x.amount >= 0 ? "#b5d8c8" : "#eab1b1" }}>{x.amount >= 0 ? "+" : ""}{fmtMoney(x.amount, prec)}</strong></td>
                    </tr>
                  ))}
                  {!filteredCfItems.length && (
                    <tr>
                      <td colSpan={8}>
                        <div className="empty-state">
                          <h3>No posted cash or wallet movements match this filter</h3>
                          <p>Posted receipts, deposits, payroll payouts, asset purchases, expenses, capital injections, and drawings appear here automatically.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr style={{ background: "#11192350" }}>
                    <td colSpan={7}><strong>Filtered Subtotal</strong></td>
                    <td><strong>{cur} {fmtMoney(filteredCfItems.reduce((s, x) => s + x.amount, 0), prec)}</strong></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* 6. Pending / Unposted Sub-Ledger Cash Activity (transparent visibility) */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>6. Pending / Unposted Cash Activity ({totalPendingCount} items · excluded from audited totals above)</h2>
                <p>Sub-ledger verified receipts, approved/paid expenses, and unpaid payroll runs awaiting GL journal execution</p>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <Link href="/finance/reconciliation" className="exec-button ghost">Post Receipts / Expenses</Link>
                <Link href="/finance/payroll" className="exec-button ghost">Open Payroll</Link>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>TYPE</th><th>REFERENCE</th><th>DATE</th><th>DESCRIPTION / METHOD</th><th>STATUS</th><th>AMOUNT</th></tr>
                </thead>
                <tbody>
                  {pendingReceipts.map((r) => (
                    <tr key={`pr-${r.id}`}>
                      <td><span className="badge">Receipt (In)</span></td>
                      <td className="table-id">{r.receipt_no || r.id.slice(0, 8)}</td>
                      <td>{r.payment_date || String(r.created_at || "").slice(0, 10)}</td>
                      <td>{r.method || "Payment"} {r.transaction_reference ? `· ${r.transaction_reference}` : ""}</td>
                      <td><span className="badge amber">Pending GL Post</span></td>
                      <td style={{ color: "#b5d8c8" }}>+{r.currency || cur} {fmtMoney(Number(r.amount || 0), prec)}</td>
                    </tr>
                  ))}
                  {pendingExpenses.map((e) => (
                    <tr key={`pe-${e.id}`}>
                      <td><span className="badge red">Expense (Out)</span></td>
                      <td className="table-id">{e.expense_no || e.id.slice(0, 8)}</td>
                      <td>{e.expense_date || String(e.created_at || "").slice(0, 10)}</td>
                      <td>{e.category || "Expense"} — {e.description || ""}</td>
                      <td><span className="badge amber">Pending GL Post</span></td>
                      <td style={{ color: "#eab1b1" }}>-{e.currency || cur} {fmtMoney(Number(e.amount || 0), prec)}</td>
                    </tr>
                  ))}
                  {pendingPayroll.map((p) => (
                    <tr key={`pp-${p.id}`}>
                      <td><span className="badge blue">Payroll (Out)</span></td>
                      <td className="table-id">{p.run_code}</td>
                      <td>{p.pay_date}</td>
                      <td>{p.title} ({p.employee_count} staff)</td>
                      <td><span className="badge amber">{p.status} · unpaid in GL</span></td>
                      <td style={{ color: "#eab1b1" }}>-{p.currency || cur} {fmtMoney(Number(p.total_net || 0), prec)}</td>
                    </tr>
                  ))}
                  {totalPendingCount === 0 && (
                    <tr><td colSpan={6} style={{ color: "#9dd8c6", fontSize: 12 }}>✓ Zero unposted sub-ledger cash items — everything is reflected in the General Ledger.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        );
      })()}

      {/* ===================== VIEW 4: STATEMENT OF CHANGES IN EQUITY (IAS 1) ===================== */}
      {view === "equity" && (
        <div style={{ display: "grid", gap: 18 }}>
          <div className="stat-grid">
            {[
              { label: "Opening Total Equity", value: `${cur} ${fmtMoney(books.openingEquityTotal, prec)}`, note: fromDate ? `As at ${fromDate}` : "At inception" },
              { label: "Period Net Profit / (Loss)", value: `${cur} ${fmtMoney(books.netProfitPeriod, prec)}`, note: "Flows from Income Statement" },
              { label: "Net Period Change", value: `${books.closingEquityTotal - books.openingEquityTotal >= 0 ? "+" : ""}${cur} ${fmtMoney(books.closingEquityTotal - books.openingEquityTotal, prec)}`, note: `${books.equityTransactions.length} direct equity line(s)` },
              { label: "Closing Total Equity", value: `${cur} ${fmtMoney(books.closingEquityTotal, prec)}`, note: books.equityBalanced ? "✓ Matches Balance Sheet (0.00 var)" : `⚠ Variance: ${fmtMoney(books.equityVariance, prec)}` },
            ].map((k) => (
              <div className="stat-card" key={k.label}>
                <div className="stat-top"><span>{k.label}</span></div>
                <div className="stat-value" style={{ fontSize: 21, marginTop: 12 }}>{k.value}</div>
                <div className="stat-bottom">{k.note}</div>
              </div>
            ))}
          </div>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>1. Statement of Changes in Equity — Multi-Column Roll-Forward (IAS 1.106 · {cur})</h2>
                <p>{periodLabel} · Reconciles opening equity, profit/(loss), OCI reserves, capital injections &amp; partner drawings to Balance Sheet equity</p>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="exec-button ghost" onClick={() => exportEquityStatement("pdf")}><Printer size={12} /> PDF</button>
                <button type="button" className="exec-button ghost" onClick={() => exportEquityStatement("xlsx")}><FileSpreadsheet size={12} /> Excel (3 tabs)</button>
                <button type="button" className="exec-button ghost" onClick={() => exportEquityStatement("csv")}><Download size={12} /> CSV</button>
                <button type="button" className="exec-button ghost" onClick={() => exportEquityStatement("json")}><Download size={12} /> JSON</button>
                <button type="button" className="exec-button ghost" onClick={() => exportEquityStatement("email")}><Mail size={12} /> Email</button>
                <button type="button" className="exec-button ghost" onClick={() => exportEquityStatement("whatsapp")}><MessageCircle size={12} /> WhatsApp</button>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr>
                    <th>MOVEMENT / BALANCE</th>
                    <th>PARTNER CAPITAL ({cur})</th>
                    <th>PARTNER CURRENT ({cur})</th>
                    <th>DRAWINGS ({cur})</th>
                    <th>RETAINED &amp; EARNINGS ({cur})</th>
                    <th>RESERVES / OCI ({cur})</th>
                    <th>TOTAL EQUITY ({cur})</th>
                  </tr>
                </thead>
                <tbody>
                  {books.equityRollForward.map((r) => {
                    const bg =
                      r.kind === "closing"
                        ? "#182834"
                        : r.kind === "subtotal" || r.kind === "opening"
                          ? "#11192380"
                          : undefined;
                    const bold = r.kind !== "movement";
                    const fmtCell = (v: number) =>
                      Math.abs(v) < 0.005 ? "—" : v < 0 ? `(${fmtMoney(Math.abs(v), prec)})` : fmtMoney(v, prec);
                    return (
                      <tr key={r.label} style={bg ? { background: bg } : undefined}>
                        <td>{bold ? <strong>{r.label}</strong> : r.label}</td>
                        <td>{bold ? <strong>{fmtMoney(r.partnerCapital, prec)}</strong> : fmtCell(r.partnerCapital)}</td>
                        <td>{bold ? <strong>{fmtMoney(r.partnerCurrent, prec)}</strong> : fmtCell(r.partnerCurrent)}</td>
                        <td>{bold ? <strong>{r.partnerDrawings < 0 ? `(${fmtMoney(Math.abs(r.partnerDrawings), prec)})` : fmtMoney(r.partnerDrawings, prec)}</strong> : fmtCell(r.partnerDrawings)}</td>
                        <td>{bold ? <strong>{r.retainedEarnings < 0 ? `(${fmtMoney(Math.abs(r.retainedEarnings), prec)})` : fmtMoney(r.retainedEarnings, prec)}</strong> : fmtCell(r.retainedEarnings)}</td>
                        <td>{bold ? <strong>{fmtMoney(r.otherReserves, prec)}</strong> : fmtCell(r.otherReserves)}</td>
                        <td><strong>{r.total < 0 ? `(${fmtMoney(Math.abs(r.total), prec)})` : fmtMoney(r.total, prec)}</strong></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>2. Individual Partner &amp; Equity Account Roll-Forward ({books.equityAccountRollForward.length} accounts)</h2>
                <p>Tracks each partner&apos;s permanent capital, current account, drawings, retained earnings, and reserves separately</p>
              </div>
              <Link href="/finance/accounting" className="exec-button ghost">Add / Activate Equity Accounts →</Link>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>CODE</th><th>EQUITY ACCOUNT</th><th>COMPONENT</th><th>OPENING</th><th>CREDITS / ADDITIONS</th><th>DEBITS / REDUCTIONS</th><th>NET CHANGE</th><th>CLOSING ({cur})</th></tr>
                </thead>
                <tbody>
                  {books.equityAccountRollForward.map((a) => (
                    <tr key={a.id}>
                      <td className="table-id">{a.code}</td>
                      <td><strong>{a.name}</strong></td>
                      <td><span className="badge blue">{a.bucket.replace(/_/g, " ")}</span></td>
                      <td>{fmtMoney(a.opening, prec)}</td>
                      <td style={{ color: "#b5d8c8" }}>{fmtMoney(a.additions, prec)}</td>
                      <td style={{ color: "#eab1b1" }}>{a.reductions > 0 ? `(${fmtMoney(a.reductions, prec)})` : "0.00"}</td>
                      <td>{a.netChange >= 0 ? "+" : ""}{fmtMoney(a.netChange, prec)}</td>
                      <td><strong>{a.closing < 0 ? `(${fmtMoney(Math.abs(a.closing), prec)})` : fmtMoney(a.closing, prec)}</strong></td>
                    </tr>
                  ))}
                  <tr>
                    <td className="table-id">—</td>
                    <td><strong>Unclosed Earnings (Income Statement Tie-In)</strong></td>
                    <td><span className="badge neutral">retained earnings</span></td>
                    <td>{fmtMoney(books.priorUnclosedEarnings, prec)}</td>
                    <td style={{ color: "#b5d8c8" }}>{books.netProfitPeriod > 0 ? fmtMoney(books.netProfitPeriod, prec) : "0.00"}</td>
                    <td style={{ color: "#eab1b1" }}>{books.netProfitPeriod < 0 ? `(${fmtMoney(Math.abs(books.netProfitPeriod), prec)})` : "0.00"}</td>
                    <td>{books.netProfitPeriod >= 0 ? "+" : ""}{fmtMoney(books.netProfitPeriod, prec)}</td>
                    <td><strong>{books.cumulativeNetProfit < 0 ? `(${fmtMoney(Math.abs(books.cumulativeNetProfit), prec)})` : fmtMoney(books.cumulativeNetProfit, prec)}</strong></td>
                  </tr>
                  <tr style={{ background: "#182834" }}>
                    <td colSpan={3}><strong>TOTAL EQUITY (= Balance Sheet Equity)</strong></td>
                    <td><strong>{fmtMoney(books.openingEquityTotal, prec)}</strong></td>
                    <td colSpan={2} />
                    <td><strong>{books.closingEquityTotal - books.openingEquityTotal >= 0 ? "+" : ""}{fmtMoney(books.closingEquityTotal - books.openingEquityTotal, prec)}</strong></td>
                    <td><strong>{cur} {fmtMoney(books.closingEquityTotal, prec)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>3. Posted Equity Journal Movements ({books.equityTransactions.length})</h2>
                <p>Complete audit log of every posted journal line affecting equity accounts during {periodLabel}</p>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>DATE</th><th>JOURNAL</th><th>ACCOUNT</th><th>NARRATION / MEMO</th><th>DEBIT</th><th>CREDIT</th><th>EQUITY IMPACT ({cur})</th></tr>
                </thead>
                <tbody>
                  {books.equityTransactions.map((t, i) => (
                    <tr key={`${t.journalId}-${t.accountCode}-${i}`}>
                      <td>{t.entryDate}</td>
                      <td className="table-id">{t.journalNo}</td>
                      <td><span className="table-id">{t.accountCode}</span> {t.accountName}</td>
                      <td style={{ whiteSpace: "normal", minWidth: 200 }}>
                        <strong>{t.narration}</strong>
                        {t.memo && <small style={{ display: "block", color: "#8b98a9" }}>{t.memo}</small>}
                      </td>
                      <td>{t.debit > 0 ? fmtMoney(t.debit, prec) : "—"}</td>
                      <td>{t.credit > 0 ? fmtMoney(t.credit, prec) : "—"}</td>
                      <td><strong style={{ color: t.equityImpact >= 0 ? "#b5d8c8" : "#eab1b1" }}>{t.equityImpact >= 0 ? "+" : ""}{fmtMoney(t.equityImpact, prec)}</strong></td>
                    </tr>
                  ))}
                  {!books.equityTransactions.length && (
                    <tr>
                      <td colSpan={7}>
                        <div className="empty-state">
                          <h3>No direct equity journal entries posted yet</h3>
                          <p>When owners load and activate partnership equity accounts (3010–3400) and post capital injections, profit allocations, drawings, or reserve entries, every movement appears here automatically.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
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
