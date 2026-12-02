import DashboardLayout from "@/components/DashboardLayout";
import Link from "next/link";
const nav = [
  { href: "/admin", label: "Overview" }, { href: "/admin/users", label: "Users & Roles" },
  { href: "/admin/services", label: "Services" }, { href: "/admin/content", label: "Content / Blog" },
  { href: "/admin/pricing", label: "Pricing Rules" }, { href: "/admin/policies", label: "Policies" },
  { href: "/admin/complaints", label: "Complaints" }, { href: "/admin/audit-logs", label: "Audit Logs" },
  { href: "/admin/settings", label: "Settings & Social Links" },
];
export default function AdminHome() {
  return <DashboardLayout title="Administrator" nav={nav}><h1 className="text-2xl font-bold text-navy">Admin Overview</h1><div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">{["Pending Reviews","Open Complaints","Capacity","Audit Alerts"].map(x => <div key={x} className="border rounded-xl p-4"><p className="font-bold">—</p><p className="text-xs text-slate-500">{x}</p></div>)}</div><p className="mt-6 text-sm text-slate-600">Manage services, content, pricing, assignments, policies, complaints, capacity, and reports. Integrations stay disabled until owner-approved.</p></DashboardLayout>;
}
