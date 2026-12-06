import FounderLiveDashboard from "@/components/workspace/FounderLiveDashboard";
import { loadFounderDashboardData } from "@/lib/analytics/founder-loader";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Founder Live Intelligence",
  description:
    "Real-time founder analytics cockpit with live visitor & blogger detection, IFRS financial ratios, operations SLA, payroll, assets, forecasting, and links to every corner of the platform.",
};

export default async function FounderWorkspacePage() {
  const initialData = await loadFounderDashboardData();
  return <FounderLiveDashboard initialData={initialData} initialTab="overview" />;
}
