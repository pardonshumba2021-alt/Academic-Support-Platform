import { Suspense } from "react";
import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import { loadAppointmentsForHub } from "@/lib/appointments/loader";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import AppointmentsHub from "@/components/appointments/AppointmentsHub";

export const dynamic = "force-dynamic";
export const metadata = { title: "Appointments" };

export default async function StudentAppointmentsPage() {
  const [{ supabase, user, profile }, cfg] = await Promise.all([
    workspaceAccess(["student", "owner", "admin", "finance"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const data = await loadAppointmentsForHub(supabase, {
    scope: "student",
    userId: user.id,
  });

  return (
    <>
      <ModuleHeading
        section={`YOUR LEARNING · ${profile.student_code || "ASP LEARNER"}`}
        title="Tutoring & coaching appointments."
        description="Request 1-on-1 tutoring, dissertation guidance, or data-analysis walkthroughs. View your confirmed sessions, time zone, assigned contact, and rescheduling rules — no slot is confirmed until staff accepts it."
      />
      <Suspense fallback={<p className="quiet-note">Loading appointments…</p>}>
        <AppointmentsHub
          rows={data.rows}
          notes={data.notes}
          directory={data.directory}
          mode="student"
          currentUserId={user.id}
          currentRole={profile.role}
          brand={brand}
          error={data.error}
        />
      </Suspense>
    </>
  );
}
