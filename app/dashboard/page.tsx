import DashboardLayout from "@/components/DashboardLayout";
import { createClient } from "@/lib/supabase/server";
export const metadata = { title: "Student Dashboard" };
export default async function Dashboard() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: orders } = user ? await supabase.from("orders").select("*, services(title)").eq("student_id", user.id).order("created_at", { ascending: false }).limit(5) : { data: [] };
  return (
    <DashboardLayout title="Student Dashboard">
      <h1 className="text-2xl font-bold text-navy">Welcome back</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
        {[{ l: "Active Orders", v: orders?.length || 0 }, { l: "Upcoming Sessions", v: "—" }, { l: "Unread Messages", v: "—" }, { l: "Balance", v: "[CONFIRM]" }].map(c => (
          <div key={c.l} className="border rounded-xl p-4"><p className="text-2xl font-bold">{c.v}</p><p className="text-xs text-slate-500">{c.l}</p></div>
        ))}
      </div>
      <h2 className="font-bold mt-8">Recent Orders</h2>
      <div className="border rounded-xl mt-3 overflow-x-auto"><table className="w-full text-sm"><thead className="bg-grey-light"><tr><th className="p-3 text-left">Order</th><th className="p-3 text-left">Service</th><th className="p-3 text-left">Status</th><th className="p-3 text-left">Deadline</th></tr></thead><tbody>{(orders || []).map((o: any) => <tr key={o.id} className="border-t"><td className="p-3">{o.id.slice(0,8)}</td><td className="p-3">{o.services?.title}</td><td className="p-3"><span className="bg-teal-light px-2 py-1 rounded-full text-xs">{o.status}</span></td><td className="p-3">{o.deadline}</td></tr>)}</tbody></table></div>
      <a href="/dashboard/orders/new" className="inline-block mt-6 bg-teal text-white px-5 py-2.5 rounded font-bold">+ New Enquiry</a>
    </DashboardLayout>
  );
}
