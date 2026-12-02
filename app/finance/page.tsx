import DashboardLayout from "@/components/DashboardLayout";
const nav = [
  { href: "/finance", label: "Overview" }, { href: "/finance/quotes", label: "Quotes" },
  { href: "/finance/invoices", label: "Invoices" }, { href: "/finance/receipts", label: "Receipts & Payments" },
  { href: "/finance/expenses", label: "Expenses" }, { href: "/finance/ledger", label: "Ledger" },
  { href: "/finance/cash-flow", label: "Cash Flow" }, { href: "/finance/balance-sheet", label: "Balance Sheet" },
  { href: "/finance/reconciliation", label: "Reconciliation" }, { href: "/finance/reports", label: "Reports" },
];
export default function FinanceHome() {
  return <DashboardLayout title="Finance" nav={nav}><h1 className="text-2xl font-bold text-navy">Finance Overview</h1><p className="text-sm text-amber-700 bg-amber/10 border border-amber rounded p-3 mt-3">Accountant Review Required — chart of accounts, basis, currencies, tax & reports must be approved before production use. All providers disabled.</p><div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">{["Receivables","Payables","Cash by Account","Outstanding Invoices"].map(x => <div key={x} className="border rounded-xl p-4"><p className="font-bold">[CONFIRM]</p><p className="text-xs text-slate-500">{x}</p></div>)}</div><p className="mt-6 text-sm text-slate-600">Every invoice/payment/expense links to a balanced journal. Finance has no access to academic files.</p></DashboardLayout>;
}
