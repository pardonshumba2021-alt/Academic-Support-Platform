import Link from "next/link";
import {
  ArrowUpRight,
  Receipt,
  Wallet,
  Landmark,
  BookOpenCheck,
  LockKeyhole,
  ShieldCheck,
  ArrowRight,
  FileText,
  ArrowLeftRight,
  ChartNoAxesCombined,
  AlertTriangle,
  BadgeDollarSign,
  Package,
  Scale,
} from "lucide-react";
import { fmtMoney } from "@/lib/accounting/engine";

export type InvoiceRecord = {
  id: string;
  invoice_no: string;
  amount: number | string | null;
  currency: string | null;
  status: string;
  due_date: string | null;
  created_at: string;
};

export type LiveFinanceSummary = {
  postingEnabled: boolean;
  accountingBasis: string;
  reportingCurrency: string;
  transactionCurrencies: string[];
  precision: number;
  activeAccountsCount: number;
  totalAccountsCount: number;
  missingClasses: string[];
  postedJournalsCount: number;
  pendingJournalsCount: number;
  totalCashBalance: number;
  totalReceivables: number;
  totalCustomerAdvances: number;
  totalAssets: number;
  totalLiabilities: number;
  totalEquityWithEarnings: number;
  salesRevenue: number;
  totalExpenses: number;
  netProfitPeriod: number;
  booksInAgreement: boolean;
  unpostedSubledgerCount: number;
  verifiedReceiptsCount: number;
  totalExpensesCount: number;
  verifiedConceptsCount: number;
  totalConceptsCount: number;
};

export default function FinanceOverview({
  invoices,
  error,
  preview = false,
  liveSummary,
}: {
  invoices: InvoiceRecord[];
  error?: string;
  preview?: boolean;
  liveSummary?: LiveFinanceSummary;
}) {
  const url = (p: string) => (preview ? `/design-preview?view=${p}` : p);
  const grouped = invoices.reduce<
    Record<string, { amount: number; count: number; missing: number }>
  >((acc, r) => {
    const c = r.currency || "Unspecified";
    if (!acc[c]) acc[c] = { amount: 0, count: 0, missing: 0 };
    if (r.amount === null || !Number.isFinite(Number(r.amount))) acc[c].missing++;
    else acc[c].amount += Number(r.amount);
    acc[c].count++;
    return acc;
  }, {});

  const cur = liveSummary?.reportingCurrency || "USD";
  const prec = liveSummary?.precision ?? 2;
  const active = Boolean(liveSummary?.postingEnabled);

  const statCards = liveSummary
    ? [
        {
          title: "Total sales revenue",
          value: `${cur} ${fmtMoney(liveSummary.salesRevenue, prec)}`,
          note: "Recognised sales, net of discounts and returns · posted GL",
          icon: BadgeDollarSign,
        },
        {
          title: "Total expenses",
          value: `${cur} ${fmtMoney(liveSummary.totalExpenses, prec)}`,
          note: "Recognised expenses · posted GL",
          icon: Receipt,
        },
        {
          title: "Balance · Net profit / (loss)",
          value: `${cur} ${fmtMoney(liveSummary.netProfitPeriod, prec)}`,
          note: "Sales and other income less expenses · not cash balance",
          icon: ChartNoAxesCombined,
        },
        {
          title: "Cash & bank balance",
          value: `${cur} ${fmtMoney(liveSummary.totalCashBalance, prec)}`,
          note: "Posted cash, bank and mobile-wallet balances",
          icon: Landmark,
        },
        {
          title: "Accounts receivable (GL)",
          value: `${cur} ${fmtMoney(liveSummary.totalReceivables, prec)}`,
          note: `Customer advances: ${cur} ${fmtMoney(liveSummary.totalCustomerAdvances, prec)}`,
          icon: Wallet,
        },
        {
          title: "Invoices & sub-ledger",
          value: error ? "—" : String(invoices.length).padStart(2, "0"),
          note:
            liveSummary.unpostedSubledgerCount > 0
              ? `${liveSummary.unpostedSubledgerCount} eligible doc(s) awaiting GL journal`
              : `${liveSummary.verifiedReceiptsCount} verified receipts · ${liveSummary.totalExpensesCount} expenses`,
          icon: Receipt,
        },
      ]
    : [
        {
          title: "Invoices loaded",
          value: error ? "—" : String(invoices.length).padStart(2, "0"),
          note: "Latest records · commercial register",
          icon: Receipt,
        },
        {
          title: "Receivables",
          value: "—",
          note: error ? "Ledger totals unavailable" : "Owner or finance role required for GL totals",
          icon: Wallet,
        },
        {
          title: "Cash & bank balances",
          value: "—",
          note: error ? "Ledger totals unavailable" : "Owner or finance role required for GL totals",
          icon: Landmark,
        },
        {
          title: "Accounting controls",
          value: error ? "Unavailable" : "Restricted",
          note: "Database RLS protects ledger balances",
          icon: LockKeyhole,
        },
      ];

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            <span className="short-rule" /> FINANCE CENTRE
          </p>
          <h1>Good decisions start with clear, agreed books.</h1>
          <p>
            Single double-entry General Ledger powering your Trial Balance, Balance Sheet, Cash
            Flow, Reconciliation, and multi-currency sub-ledgers.
          </p>
        </div>
        <div className="heading-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link className="exec-button ghost" href={url("/finance/accounting")}>
            <BookOpenCheck size={14} /> Accounting controls
          </Link>
          {!preview && <Link className="exec-button ghost" href="/finance/profit-loss">
            <ChartNoAxesCombined size={14} /> Profit or loss
          </Link>}
          <Link className="exec-button primary" href={url("/finance/invoices")}>
            <Receipt size={14} /> Invoice register
          </Link>
        </div>
      </div>

      {liveSummary ? (
        <div
          className={
            active && liveSummary.booksInAgreement
              ? "governance-success"
              : !liveSummary.booksInAgreement
                ? "error-note"
                : "info-note"
          }
          style={{ display: "flex", gap: 11, alignItems: "flex-start", marginTop: 0, marginBottom: 18 }}
        >
          {liveSummary.booksInAgreement ? (
            <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          ) : (
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          )}
          <div>
            <strong>
              {active
                ? liveSummary.booksInAgreement
                  ? `Double-entry ledger active & all books in agreement (${cur}).`
                  : "Ledger variance detected — review Trial Balance immediately."
                : "Accounting posting gate disabled."}
            </strong>{" "}
            Basis: <strong>{liveSummary.accountingBasis.toUpperCase()}</strong> · Currencies:{" "}
            <strong>{liveSummary.transactionCurrencies.join(", ")}</strong> (IAS 21 spot FX →{" "}
            {cur}) · <strong>{liveSummary.activeAccountsCount}</strong> active reviewed accounts ·{" "}
            <strong>
              {liveSummary.verifiedConceptsCount}/{liveSummary.totalConceptsCount}
            </strong>{" "}
            accounting concepts verified.
            {liveSummary.missingClasses.length > 0 && (
              <div style={{ marginTop: 4, fontSize: 11, color: "#d9c08e" }}>
                Starter COA reminder: no active reviewed accounts yet in{" "}
                <strong>{liveSummary.missingClasses.join(", ")}</strong>.{" "}
                <Link
                  href={url("/finance/accounting")}
                  style={{ color: "#9dd8c6", textDecoration: "underline" }}
                >
                  Load starter partnership accounts →
                </Link>
              </div>
            )}
          </div>
        </div>
      ) : !error && (
        <div className="info-note" style={{ marginTop: 0 }}>
          <ShieldCheck size={18} />
          <span>
            <strong>Finance access overview.</strong> Commercial registers are accessible here;
            live General Ledger totals and IAS 21 multi-currency posting are enforced by PostgreSQL
            RLS for <code>owner</code> and <code>finance</code> accounts.
          </span>
        </div>
      )}

      {error && (
        <div className="error-note" role="alert">
          {error}
        </div>
      )}

      {liveSummary && <p className="quiet-note" style={{ marginBottom: 10 }}>Totals cover all posted journal dates in {cur}. Unposted invoices and receipts are excluded from ledger totals.</p>}
      <div className="stat-grid finance-stat-grid">
        {statCards.map((x) => (
          <div className="stat-card" key={x.title}>
            <div className="stat-top">
              <span>{x.title}</span>
              <span className="stat-icon">
                <x.icon size={15} />
              </span>
            </div>
            <div className="stat-value" style={{ fontSize: 22, marginTop: 12 }}>
              {x.value}
            </div>
            <div className="stat-bottom">{x.note}</div>
          </div>
        ))}
      </div>

      <div className="overview-columns">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Invoice document totals</h2>
              <p>Nominal face values from invoice sub-ledger, separated by currency</p>
            </div>
            <span className="panel-tag gold">SUB-LEDGER REGISTER</span>
          </div>
          <div className="panel-body">
            {Object.keys(grouped).length ? (
              <table className="exec-table">
                <thead>
                  <tr>
                    <th>CURRENCY</th>
                    <th>DOCUMENTS</th>
                    <th>FACE VALUE</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(grouped).map(([currency, x]) => (
                    <tr key={currency}>
                      <td>
                        <strong>{currency}</strong>
                      </td>
                      <td>{x.count}</td>
                      <td>
                        {x.missing
                          ? "Incomplete amounts"
                          : x.amount.toLocaleString("en-GB", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty-state" style={{ padding: "22px 10px" }}>
                <Receipt size={25} />
                <h3>No invoice documents recorded yet</h3>
                <p>
                  Create an invoice with Debit/Credit Chart of Accounts codes and use{" "}
                  <strong>→ GL Journal</strong> to post directly to the ledger.
                </p>
              </div>
            )}
            <p className="quiet-note" style={{ marginTop: 20 }}>
              Unlike currencies are never summed raw. Foreign-currency documents (such as ZWG) enter
              the General Ledger translated to {cur} at your documented RBZ spot rate under IAS 21.
            </p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Integrated control status</h2>
              <p>Single-source-of-truth accounting foundation</p>
            </div>
            <BookOpenCheck size={18} color="#c5b486" />
          </div>
          <div className="panel-body">
            {[
              {
                label: "Chart of Accounts wired to Invoices, Receipts & Expenses",
                ok: (liveSummary?.activeAccountsCount ?? 0) >= 2,
              },
              {
                label: "IAS 21 multi-currency spot FX & automatic rounding balance",
                ok: active,
              },
              {
                label: "3-way Segregation of Duties & reversal-only corrections",
                ok: active,
              },
              {
                label: "Dr = Cr · A = L + E · Cash Flow = Balance Sheet Cash",
                ok: Boolean(liveSummary?.booksInAgreement),
              },
            ].map((t) => (
              <div className="readiness-row" key={t.label}>
                <span>
                  <i style={t.ok ? { background: "#7fb8a0" } : undefined} />
                  {t.label}
                </span>
              </div>
            ))}
            <div className="ledger-equation">
              <span>
                Dr<small>DEBITS</small>
              </span>
              <span style={{ fontSize: 20, color: "#718a80" }}>=</span>
              <span>
                Cr<small>CREDITS</small>
              </span>
            </div>
            <Link className="text-link" href={url("/finance/ledger")}>
              Open General Ledger &amp; Trial Balance <ArrowRight size={13} />
            </Link>
          </div>
        </section>
      </div>

      <div className="section-title-row">
        <div>
          <h2>Finance activity map</h2>
          <p>Every sub-ledger and financial statement connected to one Chart of Accounts.</p>
        </div>
        <span className="read-only-label">
          {active ? "LEDGER LIVE · MANUAL PAYMENTS" : "POSTING GATE CLOSED"}
        </span>
      </div>
      <div className="module-grid" style={{ marginBottom: 26 }}>
        {[
          {
            icon: FileText,
            title: "Quotes & invoices",
            text: "Non-posting quotes and COA-linked invoices with 1-click GL journal preparation.",
            href: "/finance/invoices",
          },
          {
            icon: Wallet,
            title: "Receipts & verification",
            text: "Manual payment verification (EcoCash, InnBucks, OneMoney, POSB) linked straight to bank GL accounts.",
            href: "/finance/receipts",
          },
          {
            icon: Landmark,
            title: "Expenses & payables",
            text: "Operating bills coded to Expense/Asset & Cash/Payable accounts with full IAS 21 FX support.",
            href: "/finance/expenses",
          },
          {
            icon: BadgeDollarSign,
            title: "Monthly Payroll & Employees",
            text: "Employee register, platform RBAC access linking, monthly runs, PDF payslips, GL journals & all-format import/export.",
            href: "/finance/payroll",
          },
          {
            icon: Package,
            title: "Fixed & Business Asset Register",
            text: "Non-Current & Current assets, IAS 16 monthly depreciation, employee custodians & CSV/PDF/XLSX import/export.",
            href: "/finance/assets",
          },
          {
            icon: ArrowLeftRight,
            title: "Reconciliation & tie-out",
            text: "Bank & mobile-wallet statement matching plus unposted sub-ledger clearance.",
            href: "/finance/reconciliation",
          },
          {
            icon: BookOpenCheck,
            title: "General Ledger & Trial Balance",
            text: "Chronological running account ledgers, Trial Balance, and 11 live accounting concept checks.",
            href: "/finance/ledger",
          },
          {
            icon: ChartNoAxesCombined,
            title: "Balance Sheet (IAS 1)",
            text: "Classified Current & Non-Current Assets and Liabilities, ratios, and Asset Register NBV tie-out.",
            href: "/finance/balance-sheet",
          },
          {
            icon: ArrowRight,
            title: "Cash Flow (IAS 7)",
            text: "Direct & indirect operating, investing, financing, FX effects, per-wallet roll-forward & underlying cash lines.",
            href: "/finance/cash-flow",
          },
          {
            icon: Scale,
            title: "Changes in Equity (IAS 1.106)",
            text: "Multi-column equity roll-forward for Partner Capital, Current Accounts, Drawings, Retained Earnings & Reserves.",
            href: "/finance/equity",
          },
          {
            icon: PrinterIcon,
            title: "Reports & exports",
            text: "Branded PDF, CSV, Excel, Email & WhatsApp exports for every register and statement.",
            href: "/finance/reports",
          },
        ].map((c) => (
          <Link className="panel module-card" href={url(c.href)} key={c.title}>
            <span className="module-card-icon">
              <c.icon size={20} />
            </span>
            <h2>{c.title}</h2>
            <p>{c.text}</p>
            <span className="text-link">
              Open module <ArrowUpRight size={12} />
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}

function PrinterIcon({ size }: { size?: number }) {
  return <FileText size={size} />;
}
