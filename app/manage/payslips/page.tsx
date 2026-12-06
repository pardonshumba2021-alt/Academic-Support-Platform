import { workspaceAccess } from "@/lib/workspace/access";
import { ALL_ROLES } from "@/lib/constants/roles";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import MyPayslipsView from "@/components/workspace/MyPayslipsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Payslips" };

export default async function Page() {
  const [{ supabase, profile }, cfg] = await Promise.all([
    workspaceAccess(ALL_ROLES),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);

  const { data: employee } = await supabase
    .from("employees")
    .select("*")
    .eq("profile_id", profile.id)
    .maybeSingle();

  let payslips: Record<string, any>[] = [];
  if (employee?.id) {
    const { data } = await supabase
      .from("payroll_items")
      .select("*, payroll_runs(run_code,period_month,pay_date,title,currency,status)")
      .eq("employee_id", employee.id)
      .order("created_at", { ascending: false })
      .limit(120);
    payslips = data || [];
  }

  return <MyPayslipsView brand={brand} employee={employee || null} payslips={payslips} />;
}
