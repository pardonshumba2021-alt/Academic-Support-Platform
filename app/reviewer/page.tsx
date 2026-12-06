import { Suspense } from "react";
import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import { loadOrdersForHub } from "@/lib/orders/loader";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import OrdersHub from "@/components/orders/OrdersHub";

export const metadata = { title: "Reviewer workspace" };

export default async function ReviewerPage() {
  const [{ supabase, user, profile }, cfg] = await Promise.all([
    workspaceAccess(["reviewer", "owner", "admin"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const { rows, staffOptions, error } = await loadOrdersForHub(supabase, {
    scope: "all",
    userId: user.id,
    includeStaff: true,
  });

  return (
    <>
      <ModuleHeading
        section="QUALITY & INTEGRITY REVIEW"
        title="Review queue & file verification."
        description="Inspect submitted and awaiting-review orders, download student drafts and completed deliverables, upload reviewed feedback, and update integrity flags."
      />
      <Suspense fallback={<p className="quiet-note">Loading review queue…</p>}>
        <OrdersHub
          rows={rows}
          mode="staff"
          currentUserId={user.id}
          currentRole={profile.role}
          staffOptions={staffOptions}
          brand={brand}
          error={error}
        />
      </Suspense>
    </>
  );
}
