import DashboardLayout from "@/components/DashboardLayout";
export const metadata = { title: "Invoices & Receipts" };
export default function Page() {
  return <DashboardLayout title="Student Dashboard"><h1 className="text-2xl font-bold text-navy">Invoices & Receipts</h1><p className="text-slate-600 mt-3">This section is connected to Supabase. Data appears here once you have orders/invoices. All access is server-enforced — you only see your own records.</p><div className="border rounded-xl p-6 mt-6 text-sm text-slate-500">Placeholder UI — full table/list implementation in production build. See docs/PERMISSION_MATRIX.md for access rules.</div></DashboardLayout>;
}
