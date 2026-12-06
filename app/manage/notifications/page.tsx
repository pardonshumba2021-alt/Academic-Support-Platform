import { workspaceAccess } from "@/lib/workspace/access";
import { ALL_ROLES, roleLabel } from "@/lib/constants/roles";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import NotificationsCentre from "@/components/workspace/NotificationsCentre";

export const metadata = { title: "Notifications" };

export default async function ManageNotificationsPage() {
  const { supabase, user, profile } = await workspaceAccess(ALL_ROLES);
  const { data } = await supabase
    .from("notifications")
    .select("id,type,title,body,is_read,action_url,created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(80);

  return (
    <>
      <ModuleHeading
        section="COMMUNICATIONS & ALERTS"
        title="Your Notifications"
        description={`Account alerts and background device push settings for ${roleLabel(profile.role)}. Tap Enable Device Alerts to receive instant notifications on this phone or computer.`}
      />
      <NotificationsCentre mode="student" initialInbox={(data || []) as any[]} />
    </>
  );
}
