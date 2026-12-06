import { workspaceAccess } from "@/lib/workspace/access";
import { getNotificationProviderStatus } from "@/lib/notifications/dispatcher";
import { DELIVERY_STAFF_ROLES } from "@/lib/constants/roles";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import NotificationsCentre from "@/components/workspace/NotificationsCentre";

export const metadata = { title: "Staff Notifications" };

export default async function TutorNotificationsPage() {
  const { supabase, user } = await workspaceAccess([...DELIVERY_STAFF_ROLES, "owner", "admin"]);
  const [inboxRes, dispatchRes] = await Promise.all([
    supabase
      .from("notifications")
      .select("id,type,title,body,is_read,action_url,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("notification_dispatches")
      .select(
        "id,event_type,order_code,channel,recipient_label,recipient_target,subject,message,status,provider,provider_response,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  return (
    <>
      <ModuleHeading
        section="ASSIGNED WORK"
        title="Notifications"
        description="Track assigned order alerts, student file uploads, and WhatsApp/email delivery records for your cases."
      />
      <NotificationsCentre
        mode="staff"
        initialInbox={(inboxRes.data || []) as any[]}
        initialDispatches={(dispatchRes.data || []) as any[]}
        providerStatus={getNotificationProviderStatus()}
        canEditConfig={false}
      />
    </>
  );
}
