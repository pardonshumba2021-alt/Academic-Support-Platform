import DashboardLayout from "@/components/DashboardLayout";
export default function Reviewer() {
  return <DashboardLayout title="Reviewer"><h1 className="text-2xl font-bold text-navy">Review Queue</h1><p className="mt-2 text-slate-600">Assigned quality & policy checks only. Verify student authorship, flag integrity/privacy/quality issues, return actionable comments or approve with reason. Decision history is recorded.</p><div className="border rounded-xl p-6 mt-6 text-sm">Queue from <code>reviews</code> + <code>orders</code> where reviewer assigned.</div></DashboardLayout>;
}
