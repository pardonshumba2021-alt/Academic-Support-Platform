import { workspaceAccess } from "@/lib/workspace/access";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import NotificationsCentre from "@/components/workspace/NotificationsCentre";

export const metadata = { title: "Finance Notifications" };

export default async function FinanceNotificationsPage() {
  const { supabase, user } = await workspaceAccess(["owner", "admin", "finance"]);
  const { data } = await supabase
    .from("notifications")
    .select("id,type,title,body,is_read,action_url,created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(60);

  return (
    <>
      <ModuleHeading
        section="FINANCE WORKSPACE"
        title="Notifications"
        description="View your in-app alerts, order updates, and enable browser or phone push notifications."
      />
      <NotificationsCentre mode="student" initialInbox={(data || []) as any[]} />
    </>
  );
}
