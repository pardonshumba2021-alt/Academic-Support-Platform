import { Suspense } from "react";
import { workspaceAccess } from "@/lib/workspace/access";
import { DELIVERY_STAFF_ROLES } from "@/lib/constants/roles";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import { loadAppointmentsForHub } from "@/lib/appointments/loader";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import AppointmentsHub from "@/components/appointments/AppointmentsHub";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tutor Schedule" };

export default async function TutorSchedulePage() {
  const [{ supabase, user, profile }, cfg] = await Promise.all([
    workspaceAccess([...DELIVERY_STAFF_ROLES, "owner", "admin"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const data = await loadAppointmentsForHub(supabase, {
    scope: "tutor",
    userId: user.id,
  });

  return (
    <>
      <ModuleHeading
        section="TUTOR / SCHEDULE"
        title="Your coaching schedule."
        description="Review assigned learner session requests, confirm times with manual meeting links, propose alternative slots, record shared summaries, or keep private internal notes."
      />
      <Suspense fallback={<p className="quiet-note">Loading schedule…</p>}>
        <AppointmentsHub
          rows={data.rows}
          notes={data.notes}
          directory={data.directory}
          mode="tutor"
          currentUserId={user.id}
          currentRole={profile.role}
          brand={brand}
          error={data.error}
        />
      </Suspense>
    </>
  );
}
