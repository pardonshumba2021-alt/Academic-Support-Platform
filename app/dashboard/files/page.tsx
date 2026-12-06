import { workspaceAccess } from "@/lib/workspace/access";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import StudentFilesVault from "@/components/orders/StudentFilesVault";

export const metadata = { title: "Files & Downloads" };

export default async function StudentFilesPage() {
  const { supabase, user, profile } = await workspaceAccess([
    "student",
    "owner",
    "admin",
    "finance",
  ]);
  const { data, error } = await supabase
    .from("orders")
    .select("id,order_code,subject,status")
    .eq("student_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <>
      <ModuleHeading
        section="PRIVATE DOCUMENTS"
        title="Upload & download your work."
        description="Securely upload briefs, drafts, PDF, Word, Excel, CSV, PowerPoint, photos, and ZIP files (up to 50 MB each), and download completed work uploaded by your tutor or founder."
      />
      {error && (
        <div className="error-note" role="alert" style={{ marginBottom: 16 }}>
          Could not load your orders ({error.code}).
        </div>
      )}
      <StudentFilesVault
        orders={(data || []).map((o: any) => ({
          id: o.id,
          order_code: o.order_code || o.id,
          subject: o.subject || "Learning request",
          status: o.status,
        }))}
        currentUserId={user.id}
        currentRole={profile.role}
      />
    </>
  );
}
