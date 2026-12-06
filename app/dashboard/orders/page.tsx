import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import { loadOrdersForHub } from "@/lib/orders/loader";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import OrdersHub from "@/components/orders/OrdersHub";

export const metadata = { title: "My Orders" };

export default async function StudentOrdersPage() {
  const [{ supabase, user, profile }, cfg] = await Promise.all([
    workspaceAccess(["student", "owner", "admin", "finance"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const { rows, error } = await loadOrdersForHub(supabase, {
    scope: "student",
    userId: user.id,
  });

  return (
    <>
      <div className="page-heading">
        <ModuleHeading
          section={`YOUR LEARNING · ${profile.student_code || "ASP STUDENT"}`}
          title="Your orders & documents."
          description="Track sequential ASP order IDs, upload supporting files (PDF, Word, Excel, CSV, photos), download completed work, or print PDF order sheets."
        />
        <Link href="/dashboard/orders/new" className="exec-button primary" style={{ marginTop: 15 }}>
          New order <ArrowUpRight size={14} />
        </Link>
      </div>
      <Suspense fallback={<p className="quiet-note">Loading orders…</p>}>
        <OrdersHub
          rows={rows}
          mode="student"
          currentUserId={user.id}
          currentRole={profile.role}
          brand={brand}
          error={error}
        />
      </Suspense>
    </>
  );
}
