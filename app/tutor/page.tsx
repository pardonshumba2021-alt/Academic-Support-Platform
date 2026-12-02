import DashboardLayout from "@/components/DashboardLayout";
import { Calendar, Clock, AlertTriangle, FileText } from "lucide-react";
const nav = [
  { href: "/tutor", label: "My Cases", icon: FileText },
  { href: "/tutor/schedule", label: "Schedule", icon: Calendar },
  { href: "/tutor/time-log", label: "Time Log", icon: Clock },
  { href: "/tutor/escalations", label: "Escalations", icon: AlertTriangle },
];
export default function TutorHome() {
  return <DashboardLayout title="Tutor / Analyst" nav={nav}><h1 className="text-2xl font-bold text-navy">My Assigned Cases</h1><p className="text-slate-600 mt-2">You only see cases assigned to you. Review scope & integrity flags first. Never write assessed work for submission.</p><div className="border rounded-xl p-6 mt-6 text-sm">Cases will appear here from Supabase <code>orders</code> where <code>assigned_to = you</code>. Accept / Decline / Declare Conflict, schedule sessions, add progress notes, submit for review.</div></DashboardLayout>;
}
