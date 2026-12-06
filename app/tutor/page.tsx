import { Suspense } from "react";
import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import { loadOrdersForHub } from "@/lib/orders/loader";
import { DELIVERY_STAFF_ROLES } from "@/lib/constants/roles";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import OrdersHub from "@/components/orders/OrdersHub";

export const metadata = { title: "Tutor workspace" };

export default async function TutorHome() {
  const [{ supabase, user, profile }, cfg] = await Promise.all([
    workspaceAccess([...DELIVERY_STAFF_ROLES, "owner", "admin"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const { rows, staffOptions, error } = await loadOrdersForHub(supabase, {
    scope: DELIVERY_STAFF_ROLES.includes(profile.role) ? "assigned" : "all",
    userId: user.id,
    includeStaff: true,
  });

  return (
    <>
      <ModuleHeading
        section="ASSIGNED WORK"
        title="My assigned cases & files."
        description="Open any case to view full student contact & institution details, download student briefs/datasets, upload completed work (auto-notifying the student), and update progress."
      />
      <Suspense fallback={<p className="quiet-note">Loading assigned cases…</p>}>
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
