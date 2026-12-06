import FounderLiveDashboard from "@/components/workspace/FounderLiveDashboard";
import { loadFounderDashboardData } from "@/lib/analytics/founder-loader";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Live Traffic & Bloggers",
  description:
    "Automatic real-time visitor telemetry, blogger & editorial platform detection, partner blogger registry, and attribution link builder.",
};

export default async function FounderAnalyticsPage() {
  const initialData = await loadFounderDashboardData();
  return <FounderLiveDashboard initialData={initialData} initialTab="traffic" />;
}
