import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import RecordTable from "@/components/workspace/RecordTable";

export const metadata = { title: "Tutor workspace" };

export default async function TutorHome() {
  const [{ supabase, user }, cfg] = await Promise.all([
    workspaceAccess(["tutor", "owner", "admin"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const { data, error } = await supabase
    .from("orders")
    .select("id,subject,academic_level,status,deadline,created_at,integrity_flag")
    .eq("assigned_to", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  const records = (data || []).map((o) => ({
    id: o.id,
    title: o.subject || "Assigned learning request",
    subtitle: o.academic_level || "Level not specified",
    status: o.status,
    deadline: o.deadline,
    created_at: o.created_at,
    flagged: o.integrity_flag,
  }));

  return (
    <>
      <ModuleHeading
        section="ASSIGNED WORK"
        title="My assigned cases."
        description="You only see cases assigned to your account. Review scope and integrity flags first. Support student authorship; never write assessed work for submission."
      />
      <RecordTable
        brand={brand}
        records={records}
        label="assigned cases"
        error={error ? `Assigned cases could not be loaded (${error.code || "unavailable"}).` : undefined}
      />
    </>
  );
}
