import DashboardLayout from "@/components/DashboardLayout";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { Users, FileText, CreditCard, ShieldCheck, Activity, MessageCircle } from "lucide-react";
import { WHATSAPP_LINK } from "@/lib/constants";

const nav = [
  { href: "/admin/founder", label: "Founder Dashboard" },
  { href: "/admin", label: "Admin Overview" },
  { href: "/admin/users", label: "Users & Roles" },
  { href: "/admin/services", label: "Services" },
  { href: "/admin/content", label: "Content" },
  { href: "/admin/pricing", label: "Pricing" },
  { href: "/admin/policies", label: "Policies" },
  { href: "/admin/complaints", label: "Complaints" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
  { href: "/admin/settings", label: "Settings & Socials" },
  { href: "/finance", label: "Finance" },
  { href: "/tutor", label: "Tutor View" },
  { href: "/reviewer", label: "Reviewer View" },
];

export default async function FounderDashboard() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user ? await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle() : { data: null };
  const isFounder = profile?.role === "owner" || profile?.role === "admin";

  if (!isFounder) {
    return (
      <DashboardLayout title="Founder Dashboard" nav={nav}>
        <div className="bg-red-50 border border-red-200 rounded-xl p-6">
          <h1 className="text-xl font-bold text-red-700 flex items-center gap-2"><ShieldCheck className="w-6 h-6" /> Founder Access Only</h1>
          <p className="text-sm mt-2">You are logged in as <b>{profile?.email || "guest"}</b> with role <b>{profile?.role || "none"}</b>. Founder Dashboard requires <b>owner</b> or <b>admin</b> role.</p>
          <p className="text-sm mt-2">If you are Pardon or Tatenda, login via <Link href="/founder-login" className="text-teal underline font-bold">Founder Login</Link> with your registered email. If you just registered, promote yourself in Supabase SQL: <code className="bg-white px-2 py-1 rounded">UPDATE profiles SET role='owner' WHERE email='you@example.com';</code></p>
          <Link href="/founder-login" className="inline-block mt-4 bg-navy text-white px-5 py-2.5 rounded font-bold">Go to Founder Login →</Link>
        </div>
      </DashboardLayout>
    );
  }

  // Live counts (RLS: owner sees all)
  const [usersRes, ordersRes, invoicesRes, auditRes, enquiriesRes] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("orders").select("id", { count: "exact", head: true }),
    supabase.from("invoices").select("id, amount, status", { count: "exact" }),
    supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(10),
    supabase.from("enquiries").select("*").order("created_at", { ascending: false }).limit(5),
  ]);

  const totalUsers = usersRes.count || 0;
  const totalOrders = ordersRes.count || 0;
  const invoices = invoicesRes.data || [];
  const totalInvoiced = invoices.reduce((s: number, i: any) => s + Number(i.amount || 0), 0);

  return (
    <DashboardLayout title="Founder Dashboard 👑" nav={nav}>
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div><h1 className="text-2xl font-bold text-navy">Founder Dashboard — Full Access</h1><p className="text-sm text-slate-600 mt-1">Welcome, <b>{profile.full_name}</b> ({profile.email}) • Role: <b>{profile.role}</b> • You can monitor & manage <b>everything</b>.</p></div>
        <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="bg-[#25D366] text-white px-4 py-2 rounded-full font-bold text-sm flex items-center gap-2"><MessageCircle className="w-4 h-4" /> WhatsApp</a>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
        {[
          { icon: Users, label: "Total Users", value: totalUsers, href: "/admin/users" },
          { icon: FileText, label: "Total Orders", value: totalOrders, href: "/dashboard/orders" },
          { icon: CreditCard, label: "Invoices Issued", value: invoices.length, href: "/finance/invoices" },
          { icon: Activity, label: "Total Invoiced", value: `$${totalInvoiced.toLocaleString()} [CONFIRM]`, href: "/finance" },
        ].map(c => (
          <Link key={c.label} href={c.href} className="border rounded-xl p-4 bg-white hover:shadow"><c.icon className="w-6 h-6 text-teal" /><p className="text-2xl font-bold mt-2">{c.value}</p><p className="text-xs text-slate-500">{c.label} →</p></Link>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mt-8">
        <section className="border rounded-xl p-5 bg-white">
          <h2 className="font-bold text-navy">📋 Recent Activity (Audit Log)</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {(auditRes.data || []).map((a: any) => <li key={a.id} className="border-b pb-2"><b>{a.action}</b> on {a.entity_type} <span className="text-slate-400 text-xs">{new Date(a.created_at).toLocaleString()}</span></li>)}
            {(!auditRes.data || auditRes.data.length === 0) && <li className="text-slate-500">No audit logs yet — actions will appear here.</li>}
          </ul>
          <Link href="/admin/audit-logs" className="text-teal font-semibold text-sm mt-3 inline-block">View all audit logs →</Link>
        </section>
        <section className="border rounded-xl p-5 bg-white">
          <h2 className="font-bold text-navy">✉️ Recent Enquiries</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {(enquiriesRes.data || []).map((e: any) => <li key={e.id} className="border-b pb-2"><b>{e.name}</b> — {e.subject}<br/><span className="text-slate-500 text-xs">{e.message?.slice(0,80)}…</span></li>)}
            {(!enquiriesRes.data || enquiriesRes.data.length === 0) && <li className="text-slate-500">No enquiries yet.</li>}
          </ul>
        </section>
      </div>

      <section className="border rounded-xl p-5 bg-white mt-6">
        <h2 className="font-bold text-navy">⚡ Quick Actions — Everything in One Place</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 text-sm">
          {[
            { href: "/admin/users", label: "Manage Users & Roles" },
            { href: "/admin/services", label: "Manage Services" },
            { href: "/admin/settings", label: "Social Links & Settings" },
            { href: "/admin/content", label: "Blog / Resources" },
            { href: "/finance/invoices", label: "Invoices" },
            { href: "/finance/receipts", label: "Verify Payments" },
            { href: "/finance/ledger", label: "Ledger" },
            { href: "/admin/policies", label: "Integrity Policy" },
          ].map(a => <Link key={a.href} href={a.href} className="border rounded-lg p-3 hover:bg-teal-light text-center font-semibold">{a.label}</Link>)}
        </div>
      </section>

      <div className="bg-amber/10 border border-amber rounded-xl p-4 mt-6 text-sm">
        <b>🔐 Founder Powers:</b> You have <b>owner</b> access — users, orders, messages, files, finance, ledger, reports, content, policies, audit logs, and settings. Audit-log coverage must be verified before relying on it. Use <b>Admin → Settings</b> to update WhatsApp number, social links, founder portfolio URLs, and payment methods anytime.
      </div>
    </DashboardLayout>
  );
}
