import DashboardLayout from "@/components/DashboardLayout";
export default function Page() { return <DashboardLayout title="Administrator"><h1 className="text-2xl font-bold text-navy">Content / Blog</h1><p className="mt-3 text-slate-600">Admin CRUD connected to Supabase tables. All actions audit-logged. See supabase/schema.sql.</p></DashboardLayout>; }
