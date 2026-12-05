import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import RecordTable from "@/components/workspace/RecordTable";

export default async function Page() {
  const [{ supabase, user }, cfg] = await Promise.all([
    workspaceAccess(["student", "owner", "admin"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const { data, error } = await supabase
    .from("orders")
    .select("id,subject,academic_level,status,deadline,created_at,integrity_flag")
    .eq("student_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <>
      <ModuleHeading
        section="YOUR LEARNING"
        title="Your progress, in one place."
        description="View, print (PDF), export, or share the learning requests attached to your account. Only staff acceptance can confirm scope, capacity, or turnaround."
      />
      <RecordTable
        brand={brand}
        records={(data || []).map((o) => ({
          id: o.id,
          title: o.subject || "Learning request",
          subtitle: o.academic_level || "Level not specified",
          status: o.status,
          deadline: o.deadline,
          created_at: o.created_at,
          flagged: o.integrity_flag,
        }))}
        error={error ? `Your order records could not be loaded (${error.code}).` : undefined}
      />
    </>
  );
}
