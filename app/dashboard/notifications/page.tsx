import { workspaceAccess } from "@/lib/workspace/access";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import NotificationsCentre from "@/components/workspace/NotificationsCentre";

export const metadata = { title: "My Notifications" };

export default async function StudentNotificationsPage() {
  const { supabase, user } = await workspaceAccess([
    "student",
    "owner",
    "admin",
    "tutor",
    "reviewer",
    "finance",
  ]);
  const { data } = await supabase
    .from("notifications")
    .select("id,type,title,body,is_read,action_url,created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(80);

  return (
    <>
      <ModuleHeading
        section="YOUR LEARNING"
        title="Notifications"
        description="Get notified whenever completed work is uploaded for your order, your order status changes, or our team sends you a message."
      />
      <NotificationsCentre mode="student" initialInbox={(data || []) as any[]} />
    </>
  );
}
