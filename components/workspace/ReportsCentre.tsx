"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Printer,
  Download,
  FileSpreadsheet,
  Mail,
  MessageCircle,
  LockKeyhole,
  ArrowUpRight,
  Calendar,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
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
  formatFxBadge,
  type AccountRow,
  type JournalLineRow,
  type JournalRow,
} from "@/lib/accounting/engine";

type Row = Record<string, any>;

type Props = {
  brand: DocumentBrand;
  role: string;
  postingEnabled: boolean;
  reportingCurrency: string;
  invoices: Row[];
  quotes: Row[];
  receipts: Row[];
  expenses: Row[];
  accounts: Row[];
  journals: Row[];
  lines: Row[];
};

function fmt(n: number): string {
  return n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function inRange(dateStr: string | null | undefined, from: string, to: string): boolean {
  if (!from && !to) return true;
  if (!dateStr) return false;
  const d = String(dateStr).slice(0, 10);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

function sumByCurrency(rows: Row[]): string {
  const totals = new Map<string, number>();
  for (const r of rows) {
    const val = Number(r.amount);
    if (!Number.isFinite(val)) continue;
    const cur = String(r.currency || "USD").toUpperCase();
    totals.set(cur, (totals.get(cur) || 0) + val);
  }
  if (!totals.size) return "0.00";
  return Array.from(totals.entries())
    .map(([c, v]) => `${c} ${fmt(v)}`)
    .join(" · ");
}

export default function ReportsCentre({
  brand,
  role,
  postingEnabled,
  reportingCurrency,
  invoices,
  quotes,
  receipts,
  expenses,
  accounts,
  journals,
  lines,
}: Props) {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState("ALL");

  const currencies = useMemo(() => {
    const s = new Set<string>();
    for (const r of [...invoices, ...quotes, ...receipts, ...expenses, ...journals]) {
      if (r.currency) s.add(String(r.currency).toUpperCase());
    }
    return ["ALL", ...Array.from(s).sort()];
  }, [invoices, quotes, receipts, expenses, journals]);

  const fInvoices = useMemo(() => {
    const match = (r: Row) =>
      currencyFilter === "ALL" || String(r.currency || "USD").toUpperCase() === currencyFilter;
    return invoices.filter(
      (r) => match(r) && inRange(r.due_date || r.created_at, fromDate, toDate),
    );
  }, [invoices, fromDate, toDate, currencyFilter]);
  const fQuotes = useMemo(() => {
    const match = (r: Row) =>
      currencyFilter === "ALL" || String(r.currency || "USD").toUpperCase() === currencyFilter;
    return quotes.filter(
      (r) => match(r) && inRange(r.validity_until || r.created_at, fromDate, toDate),
    );
  }, [quotes, fromDate, toDate, currencyFilter]);
  const fReceipts = useMemo(() => {
    const match = (r: Row) =>
      currencyFilter === "ALL" || String(r.currency || "USD").toUpperCase() === currencyFilter;
    return receipts.filter(
      (r) => match(r) && inRange(r.payment_date || r.created_at, fromDate, toDate),
    );
  }, [receipts, fromDate, toDate, currencyFilter]);
  const fExpenses = useMemo(() => {
    const match = (r: Row) =>
      currencyFilter === "ALL" || String(r.currency || "USD").toUpperCase() === currencyFilter;
    return expenses.filter(
      (r) => match(r) && inRange(r.expense_date || r.created_at, fromDate, toDate),
    );
  }, [expenses, fromDate, toDate, currencyFilter]);

  const repCur = (reportingCurrency || "USD").toUpperCase();

  // Single-source-of-truth double-entry engine (guaranteed mathematically agreed with /finance/ledger, /balance-sheet & /cash-flow)
  const filteredJournalsForEngine = useMemo(() => {
    if (currencyFilter === "ALL") return journals as JournalRow[];
    return (journals as JournalRow[]).filter(
      (j) => String(j.currency || repCur).toUpperCase() === currencyFilter,
    );
  }, [journals, currencyFilter, repCur]);

  const books = useMemo(
    () =>
      computeAccountingBooks({
        config: {
          posting_enabled: postingEnabled,
          reporting_currency: repCur,
          currency_precision: 2,
        },
        accounts: accounts as AccountRow[],
        journals: filteredJournalsForEngine,
        lines: lines as JournalLineRow[],
        fromDate,
        toDate,
      }),
    [postingEnabled, repCur, accounts, filteredJournalsForEngine, lines, fromDate, toDate],
  );

  const postedJournals = useMemo(
    () =>
      filteredJournalsForEngine.filter(
        (j) => j.status === "posted" && inRange(j.entry_date || j.created_at, fromDate, toDate),
      ),
    [filteredJournalsForEngine, fromDate, toDate],
  );
  const postedJournalMap = useMemo(
    () => new Map(postedJournals.map((j) => [j.id, j])),
    [postedJournals],
  );
  const postedLines = useMemo(
    () => lines.filter((l) => postedJournalMap.has(l.journal_id)),
    [lines, postedJournalMap],
  );
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const trialBalance = books.trialBalance;
  const tbTotalDr = books.tbTotalDebit;
  const tbTotalCr = books.tbTotalCredit;

  const periodLabel =
    fromDate || toDate ? `${fromDate || "Start"} to ${toDate || "Today"}` : "All dates";
  const curLabel = currencyFilter === "ALL" ? "All currencies" : currencyFilter;
  const stamp = new Date().toISOString().slice(0, 10);

  type ReportDef = {
    id: string;
    group: "commercial" | "ledger";
    badge: string;
    title: string;
    description: string;
    countLabel: string;
    totalLabel: string;
    headers: string[];
    numericColumns?: number[];
    rows: (string | number)[][];
    totalsRow?: string[];
    isDraft?: boolean;
    disclaimer?: string;
    manageHref?: string;
  };

  const revRows = books.revenueRows;
  const expRows = books.expenseRows;
  const totalRevenue = books.totalRevenue;
  const totalLedgerExp = books.totalExpenses;
  const netSurplus = books.netProfitPeriod;

  const bsRows = [
    ...books.currentAssetRows,
    ...books.nonCurrentAssetRows,
    ...books.liabilityRows,
    ...books.equityRows,
  ];
  const totalAssets = books.totalAssets;
  const totalLiabilities = books.totalLiabilities;
  const totalEquity = books.totalEquityWithEarnings;

  const reports: ReportDef[] = [
    {
      id: "invoices-register",
      group: "commercial",
      badge: "INVOICE REGISTER",
      title: "Invoices Report",
      description: "All recorded client invoices across draft, sent, paid, overdue, and cancelled statuses.",
      countLabel: `${fInvoices.length} invoices`,
      totalLabel: sumByCurrency(fInvoices),
      headers: ["Invoice No.", "Currency", "Amount", "Status", "Due Date", "Student ID"],
      numericColumns: [2],
      rows: fInvoices.map((r) => [
        r.invoice_no || "",
        r.currency || "USD",
        r.amount !== null && r.amount !== undefined ? Number(r.amount) : "",
        r.status || "",
        r.due_date || "",
        r.student_id || "",
      ]),
      manageHref: role === "finance" ? "/finance/manage/invoices" : "/admin/manage/invoices",
    },
    {
      id: "quotes-register",
      group: "commercial",
      badge: "QUOTATION REGISTER",
      title: "Quotations Report",
      description: "Issued and draft service quotations with validity dates and statuses.",
      countLabel: `${fQuotes.length} quotes`,
      totalLabel: sumByCurrency(fQuotes),
      headers: ["Quote No.", "Currency", "Amount", "Status", "Valid Until", "Student ID"],
      numericColumns: [2],
      rows: fQuotes.map((r) => [
        r.quote_no || "",
        r.currency || "USD",
        r.amount !== null && r.amount !== undefined ? Number(r.amount) : "",
        r.status || "",
        r.validity_until || "",
        r.student_id || "",
      ]),
      manageHref: role === "finance" ? "/finance/manage/quotes" : "/admin/manage/quotes",
    },
    {
      id: "receipts-register",
      group: "commercial",
      badge: "RECEIPTS REGISTER",
      title: "Verified & Pending Receipts",
      description: "Manual payment verification records including method, reference, and verifier ID.",
      countLabel: `${fReceipts.length} receipts`,
      totalLabel: sumByCurrency(fReceipts.filter((r) => r.status === "verified")),
      headers: [
        "Receipt No.",
        "Payment Date",
        "Method",
        "Reference",
        "Currency",
        "Amount",
        "Status",
        "Verified By",
      ],
      numericColumns: [5],
      rows: fReceipts.map((r) => [
        r.receipt_no || "",
        r.payment_date || "",
        r.method || "",
        r.transaction_reference || "",
        r.currency || "USD",
        r.amount !== null && r.amount !== undefined ? Number(r.amount) : "",
        r.status || "",
        r.verified_by ? String(r.verified_by).slice(0, 8) : "pending",
      ]),
      manageHref: role === "finance" ? "/finance/manage/receipts" : "/admin/manage/receipts",
    },
    {
      id: "expenses-register",
      group: "commercial",
      badge: "EXPENSE REGISTER",
      title: "Expenses & Payables Report",
      description: "Recorded partnership operating expenses by category, payment source, and approval status.",
      countLabel: `${fExpenses.length} expenses`,
      totalLabel: sumByCurrency(fExpenses),
      headers: ["Expense No.", "Date", "Category", "Description", "Paid From", "Currency", "Amount", "Status"],
      numericColumns: [6],
      rows: fExpenses.map((r) => [
        r.expense_no || "",
        r.expense_date || "",
        r.category || "",
        r.description || "",
        r.paid_from || "",
        r.currency || "USD",
        r.amount !== null && r.amount !== undefined ? Number(r.amount) : "",
        r.status || "",
      ]),
      manageHref: role === "finance" ? "/finance/manage/expenses" : "/admin/manage/expenses",
    },
    {
      id: "trial-balance",
      group: "ledger",
      badge: "TRIAL BALANCE",
      title: `Posted-Ledger Trial Balance (${repCur})`,
      description: `Cumulative as-of Trial Balance computed exclusively from immutable POSTED journals translated into ${repCur} under IAS 21.`,
      countLabel: `${trialBalance.length} active accounts · ${books.postedJournalsCount} posted journals`,
      totalLabel: `Dr ${fmt(tbTotalDr)} / Cr ${fmt(tbTotalCr)} ${repCur}`,
      headers: ["Code", "Account", "Class", `Total Dr (${repCur})`, `Total Cr (${repCur})`, `Net Dr (${repCur})`, `Net Cr (${repCur})`],
      numericColumns: [3, 4, 5, 6],
      rows: trialBalance.map((r) => [
        r.code,
        r.name,
        r.classification,
        Number(r.debit.toFixed(2)),
        Number(r.credit.toFixed(2)),
        Number(r.netDebit.toFixed(2)),
        Number(r.netCredit.toFixed(2)),
      ]),
      totalsRow: ["", books.tbBalanced ? "TOTAL (BALANCED)" : "TOTAL (VARIANCE)", "", fmt(tbTotalDr), fmt(tbTotalCr), fmt(books.tbNetDebit), fmt(books.tbNetCredit)],
      isDraft: !postingEnabled,
      disclaimer: `All foreign-currency entries (e.g. ZWG) are stored with original amounts and translated half-up into ${repCur} at documented spot FX rates (IAS 21).`,
      manageHref: "/finance/ledger",
    },
    {
      id: "general-ledger",
      group: "ledger",
      badge: "GENERAL LEDGER",
      title: `Posted General Ledger Extract (${repCur})`,
      description: "Line-by-line extract of every immutable posted journal line including original FX amount, spot rate, and source.",
      countLabel: `${postedLines.length} posted lines`,
      totalLabel: `${postedJournals.length} posted journals`,
      headers: ["Date", "Journal No.", "Tx Cur / FX", "Account", "Narration / Memo", `Dr (${repCur})`, `Cr (${repCur})`],
      numericColumns: [5, 6],
      rows: postedLines.map((l) => {
        const j = postedJournalMap.get(l.journal_id);
        const a = accountMap.get(l.account_id);
        const fx = j ? formatFxBadge(j, repCur) : null;
        const txAmt = Number(l.tx_debit || l.tx_credit || 0);
        const curInfo = fx ? `${j?.currency} ${fmt(txAmt)} @ ${fx}` : repCur;
        return [
          j?.entry_date || "",
          j?.journal_no || "",
          curInfo,
          a ? `${a.account_code} · ${a.account_name}` : l.account_id,
          l.memo || j?.narration || "",
          Number(l.debit || 0),
          Number(l.credit || 0),
        ];
      }),
      isDraft: !postingEnabled,
      manageHref: "/finance/ledger",
    },
    {
      id: "income-expense",
      group: "ledger",
      badge: "INCOME & EXPENSE",
      title: `Income & Expense Statement (${repCur})`,
      description: "Posted revenue less posted expense accounts for the selected period (ties directly into Balance Sheet equity).",
      countLabel: `${revRows.length + expRows.length} P&L accounts`,
      totalLabel: `Net ${fmt(netSurplus)} ${repCur}`,
      headers: ["Code", "Account", "Class", `Debit (${repCur})`, `Credit (${repCur})`, `Net Contribution (${repCur})`],
      numericColumns: [3, 4, 5],
      rows: [...revRows, ...expRows].map((r) => [
        r.code,
        r.name,
        r.classification,
        Number(r.debit.toFixed(2)),
        Number(r.credit.toFixed(2)),
        Number((r.classification === "revenue" ? r.normalBalance : -r.normalBalance).toFixed(2)),
      ]),
      totalsRow: [
        "",
        "NET PROFIT / (LOSS)",
        "",
        fmt(totalLedgerExp),
        fmt(totalRevenue),
        fmt(netSurplus),
      ],
      isDraft: !postingEnabled,
      disclaimer:
        "Computed strictly from posted journal lines via the shared double-entry engine. Confirm year-end tax and partner profit-sharing allocations with your accountant.",
      manageHref: "/finance/balance-sheet",
    },
    {
      id: "balance-sheet",
      group: "ledger",
      badge: "BALANCE SHEET · IAS 1",
      title: `Statement of Financial Position (${repCur})`,
      description: "Classified Current & Non-Current Assets and Liabilities + Partnership Equity (contra accounts netted in-class).",
      countLabel: `${bsRows.length} balance-sheet accounts`,
      totalLabel: `NCA ${fmt(books.totalNonCurrentAssets)} · CA ${fmt(books.totalCurrentAssets)} · NCL ${fmt(books.totalNonCurrentLiabilities)} · CL ${fmt(books.totalCurrentLiabilities)} ${repCur}`,
      headers: ["Code", "Account", "Class", "Sub-Class", `Debit (${repCur})`, `Credit (${repCur})`, `Balance (${repCur})`],
      numericColumns: [4, 5, 6],
      rows: [
        ...bsRows.map((r) => [
          r.code,
          r.name,
          r.classification,
          r.subClassification,
          Number(r.debit.toFixed(2)),
          Number(r.credit.toFixed(2)),
          Number(r.normalBalance.toFixed(2)),
        ]),
        ["—", "Cumulative Unclosed Net Profit / (Loss)", "equity", "Retained Earnings", 0, 0, Number(books.cumulativeNetProfit.toFixed(2))],
      ],
      totalsRow: [
        "",
        books.equationBalanced ? "A = L + E (BALANCED)" : "VARIANCE",
        "",
        `WC ${fmt(books.workingCapital)}`,
        fmt(totalAssets),
        fmt(totalLiabilities + totalEquity),
        fmt(books.equationVariance),
      ],
      isDraft: !postingEnabled,
      manageHref: "/finance/balance-sheet",
    },
    {
      id: "changes-in-equity",
      group: "ledger",
      badge: "EQUITY · IAS 1.106",
      title: `Statement of Changes in Equity (${repCur})`,
      description: "Multi-column equity roll-forward covering Partner Capital, Current Accounts, Drawings, Retained Earnings & Reserves / OCI.",
      countLabel: `${books.equityAccountRollForward.length} equity accounts`,
      totalLabel: `Closing ${fmt(books.closingEquityTotal)} ${repCur}`,
      headers: ["Movement / Balance", `Capital (${repCur})`, `Current (${repCur})`, `Drawings (${repCur})`, `Retained (${repCur})`, `Reserves (${repCur})`, `Total (${repCur})`],
      numericColumns: [1, 2, 3, 4, 5, 6],
      rows: books.equityRollForward.map((r) => [
        r.label,
        Number(r.partnerCapital.toFixed(2)),
        Number(r.partnerCurrent.toFixed(2)),
        Number(r.partnerDrawings.toFixed(2)),
        Number(r.retainedEarnings.toFixed(2)),
        Number(r.otherReserves.toFixed(2)),
        Number(r.total.toFixed(2)),
      ]),
      totalsRow: [
        books.equityBalanced ? "MATCHES BALANCE SHEET EQUITY" : "VARIANCE VS BS",
        "",
        "",
        "",
        "",
        `Var ${fmt(books.equityVariance)}`,
        fmt(books.closingEquityTotal),
      ],
      isDraft: !postingEnabled,
      manageHref: "/finance/equity",
    },
    {
      id: "cash-flow",
      group: "ledger",
      badge: "CASH FLOW (IAS 7)",
      title: `Statement of Cash Flows (${repCur})`,
      description: "Direct-method Operating, Investing & Financing cash flows, reconciled directly to Balance Sheet Cash & Bank.",
      countLabel: `${books.cashFlowItems.length} cash movements`,
      totalLabel: `Closing ${fmt(books.closingCashComputed)} ${repCur}`,
      headers: ["Activity", "Date", "Journal", "Description", "Cash / Wallet", "Counterparty", `Net Flow (${repCur})`],
      numericColumns: [6],
      rows: books.cashFlowItems.map((x) => [
        x.category.toUpperCase(),
        x.entryDate,
        x.journalNo,
        x.description,
        x.cashAccount,
        x.counterparty,
        Number(x.amount.toFixed(2)),
      ]),
      totalsRow: [
        "",
        "",
        "",
        `Opening ${fmt(books.openingCash)} + Net ${fmt(books.netCashChangePeriod)}`,
        "",
        books.cashFlowBalanced ? "CLOSING (= BS CASH)" : "VARIANCE",
        fmt(books.closingCashComputed),
      ],
      isDraft: !postingEnabled,
      manageHref: "/finance/cash-flow",
    },
  ];

  function exportReport(r: ReportDef, kind: "pdf" | "csv" | "excel") {
    const fileBase = `asp-${r.id}-${stamp}`;
    if (kind === "csv") {
      downloadCsv(fileBase, r.headers, r.rows);
      return;
    }
    if (kind === "excel") {
      downloadExcel(
        fileBase,
        r.title,
        r.headers,
        r.rows,
        brand,
        `${r.description} | Period: ${periodLabel} | Currency: ${curLabel}`,
      );
      return;
    }
    const formattedRows = r.rows.map((row) =>
      row.map((cell, idx) =>
        r.numericColumns?.includes(idx) && typeof cell === "number" ? fmt(cell) : String(cell ?? ""),
      ),
    );
    openPrintableDocument({
      filename: fileBase,
      badge: r.badge,
      title: r.title,
      subtitle: r.description,
      documentNo: `RPT-${r.id.toUpperCase()}-${stamp}`,
      status: r.isDraft ? "draft / gate closed" : "generated",
      isDraft: r.isDraft,
      brand,
      meta: [
        { label: "Period", value: periodLabel },
        { label: "Currency Filter", value: curLabel },
        { label: "Reporting Currency", value: reportingCurrency || "Not configured" },
        { label: "Record Count", value: r.countLabel },
        { label: "Summary Total", value: r.totalLabel },
        { label: "Posting Status", value: postingEnabled ? "Enabled" : "Disabled (governance gate)" },
      ],
      tables: [
        {
          caption: r.title,
          headers: r.headers,
          numericColumns: r.numericColumns,
          rows: formattedRows,
          totalsRow: r.totalsRow,
        },
      ],
      signatures: [
        { label: "Prepared By", value: "Finance / Accounts Office" },
        { label: "Reviewed By", value: "Partnership Owner" },
      ],
      disclaimer:
        r.disclaimer ||
        "Generated directly from authenticated live database records. Figures are not estimated or substituted.",
    });
  }

  function shareReport(r: ReportDef, channel: "email" | "whatsapp") {
    const body = buildShareText({
      brand,
      docLabel: r.title,
      documentNo: `RPT-${r.id.toUpperCase()}-${stamp}`,
      lines: [
        ["Period", periodLabel],
        ["Currency", curLabel],
        ["Count", r.countLabel],
        ["Summary Total", r.totalLabel],
        ["Note", "Download the full branded PDF, CSV, or Excel file from the Reports Centre to attach."],
      ],
    });
    if (channel === "email") {
      shareViaEmail(`${brand.name} — ${r.title} (${periodLabel})`, body);
    } else {
      shareViaWhatsApp(body);
    }
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {postingEnabled && (
        <div
          className={books.booksInAgreement ? "governance-success" : "error-note"}
          style={{ display: "flex", gap: 11, alignItems: "flex-start" }}
        >
          {books.booksInAgreement ? (
            <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          ) : (
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          )}
          <span>
            <strong>
              {books.booksInAgreement
                ? `All posted-ledger statements in agreement (${repCur}).`
                : "Statement disagreement detected — inspect Trial Balance."}
            </strong>{" "}
            Dr {fmt(tbTotalDr)} = Cr {fmt(tbTotalCr)} · Assets {fmt(totalAssets)} = L+E{" "}
            {fmt(totalLiabilities + totalEquity)} · Cash Flow closing{" "}
            {fmt(books.closingCashComputed)} = BS Cash {fmt(books.totalCashBalance)} · All powered
            by one shared double-entry engine.
          </span>
        </div>
      )}
      {!postingEnabled && (
        <div className="info-note">
          <LockKeyhole size={18} />
          <span>
            <strong>Journal posting gate is currently closed.</strong> Commercial register reports
            (Invoices, Quotes, Receipts, Expenses) reflect live database records right now.
            Posted-ledger reports (Trial Balance, General Ledger, Income &amp; Expense, Balance
            Sheet) show only immutable <code>posted</code> journals (currently{" "}
            <strong>{postedJournals.length}</strong>) and will populate automatically once an owner
            completes setup and enables posting under{" "}
            <Link href="/finance/accounting" style={{ textDecoration: "underline" }}>
              Accounting Controls
            </Link>
            .
          </span>
        </div>
      )}

      {/* Filter toolbar */}
      <section className="panel panel-body">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            alignItems: "flex-end",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
            <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 5, opacity: 0.8 }}>
                <Calendar size={12} /> From date
              </span>
              <input
                type="date"
                className="workspace-input"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 5, opacity: 0.8 }}>
                <Calendar size={12} /> To date
              </span>
              <input
                type="date"
                className="workspace-input"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
              <span style={{ opacity: 0.8 }}>Currency</span>
              <select
                className="workspace-input"
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value)}
              >
                {currencies.map((c) => (
                  <option key={c} value={c}>
                    {c === "ALL" ? "All currencies" : c}
                  </option>
                ))}
              </select>
            </label>
            {(fromDate || toDate || currencyFilter !== "ALL") && (
              <button
                type="button"
                className="exec-button ghost"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                  setCurrencyFilter("ALL");
                }}
              >
                Reset filters
              </button>
            )}
          </div>
          <span className="quiet-note">
            Every PDF &amp; Excel export is stamped with the official <strong>{brand.name}</strong>{" "}
            logo.
          </span>
        </div>
      </section>

      {/* Commercial registers */}
      <div>
        <h2 style={{ fontSize: 15, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 10, opacity: 0.85 }}>
          Commercial &amp; Cash-Basis Registers
        </h2>
        <div className="module-grid">
          {reports
            .filter((r) => r.group === "commercial")
            .map((r) => (
              <article key={r.id} className="panel panel-body" style={{ display: "grid", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                  <div>
                    <span className="badge blue">{r.badge}</span>
                    <h3 style={{ marginTop: 6 }}>{r.title}</h3>
                  </div>
                  {r.manageHref && (
                    <Link href={r.manageHref} className="text-link" style={{ fontSize: 12 }}>
                      Open <ArrowUpRight size={12} />
                    </Link>
                  )}
                </div>
                <p className="quiet-note">{r.description}</p>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, paddingTop: 4, borderTop: "1px solid var(--stroke)" }}>
                  <span>{r.countLabel}</span>
                  <strong>{r.totalLabel}</strong>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
                  <button type="button" className="exec-button primary" onClick={() => exportReport(r, "pdf")}>
                    <Printer size={12} /> Print / PDF
                  </button>
                  <button type="button" className="exec-button ghost" onClick={() => exportReport(r, "csv")}>
                    <Download size={12} /> CSV
                  </button>
                  <button type="button" className="exec-button ghost" onClick={() => exportReport(r, "excel")}>
                    <FileSpreadsheet size={12} /> Excel
                  </button>
                  <button type="button" className="exec-button ghost" onClick={() => shareReport(r, "email")}>
                    <Mail size={12} /> Email
                  </button>
                  <button type="button" className="exec-button ghost" onClick={() => shareReport(r, "whatsapp")}>
                    <MessageCircle size={12} /> WhatsApp
                  </button>
                </div>
              </article>
            ))}
        </div>
      </div>

      {/* Posted-ledger accounting statements */}
      <div>
        <h2 style={{ fontSize: 15, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 10, opacity: 0.85 }}>
          Posted-Ledger Financial Statements
        </h2>
        <div className="module-grid">
          {reports
            .filter((r) => r.group === "ledger")
            .map((r) => (
              <article key={r.id} className="panel panel-body" style={{ display: "grid", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                  <div>
                    <span className={`badge ${r.isDraft ? "amber" : "blue"}`}>{r.badge}</span>
                    <h3 style={{ marginTop: 6 }}>{r.title}</h3>
                  </div>
                  {r.manageHref && (
                    <Link href={r.manageHref} className="text-link" style={{ fontSize: 12 }}>
                      Ledger <ArrowUpRight size={12} />
                    </Link>
                  )}
                </div>
                <p className="quiet-note">{r.description}</p>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, paddingTop: 4, borderTop: "1px solid var(--stroke)" }}>
                  <span>{r.countLabel}</span>
                  <strong>{r.totalLabel}</strong>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
                  <button type="button" className="exec-button primary" onClick={() => exportReport(r, "pdf")}>
                    <Printer size={12} /> Print / PDF
                  </button>
                  <button type="button" className="exec-button ghost" onClick={() => exportReport(r, "csv")}>
                    <Download size={12} /> CSV
                  </button>
                  <button type="button" className="exec-button ghost" onClick={() => exportReport(r, "excel")}>
                    <FileSpreadsheet size={12} /> Excel
                  </button>
                  <button type="button" className="exec-button ghost" onClick={() => shareReport(r, "email")}>
                    <Mail size={12} /> Email
                  </button>
                  <button type="button" className="exec-button ghost" onClick={() => shareReport(r, "whatsapp")}>
                    <MessageCircle size={12} /> WhatsApp
                  </button>
                </div>
              </article>
            ))}
        </div>
      </div>
    </div>
  );
}
