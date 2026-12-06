import { loadPayrollWorkspaceData } from "@/lib/accounting/loader";
import PayrollWorkspace from "@/components/workspace/PayrollWorkspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Monthly Payroll & Employee Register" };

export default async function Page() {
  const data = await loadPayrollWorkspaceData();
  return <PayrollWorkspace {...data} />;
}
