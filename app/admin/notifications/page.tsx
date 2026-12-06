import { workspaceAccess } from "@/lib/workspace/access";
import { getNotificationProviderStatus } from "@/lib/notifications/dispatcher";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import NotificationsCentre from "@/components/workspace/NotificationsCentre";

export const metadata = { title: "Notifications & Alert Channels" };

export default async function AdminNotificationsPage() {
  const { supabase, user, profile } = await workspaceAccess([
    "owner",
    "admin",
    "reviewer",
    "tutor",
  ]);
  const isOwnerOrAdmin = profile.role === "owner" || profile.role === "admin";

  const [inboxRes, dispatchRes, settingsRes, peopleRes, paymentsRes] = await Promise.all([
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
      .limit(120),
    isOwnerOrAdmin
      ? supabase
          .from("workspace_settings")
          .select("value,workspace_revision")
          .eq("key", "notifications")
          .maybeSingle()
      : Promise.resolve({ data: null }),
    isOwnerOrAdmin
      ? supabase
          .from("profiles")
          .select("id,student_code,full_name,email,whatsapp_number,role")
          .order("full_name")
          .limit(300)
      : Promise.resolve({ data: [] }),
    isOwnerOrAdmin
      ? supabase
          .from("payment_submissions")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [] }),
  ]);

  const providers = getNotificationProviderStatus();

  return (
    <>
      <ModuleHeading
        section="COMMUNICATIONS & ALERTS"
        title="Notifications Centre"
        description="Receive instant order & payment proof alerts, verify student payments, manage ALL team WhatsApp numbers & emails, enable background device push, and inspect every dispatch."
      />
      <NotificationsCentre
        mode="staff"
        initialInbox={(inboxRes.data || []) as any[]}
        initialDispatches={(dispatchRes.data || []) as any[]}
        initialPayments={((paymentsRes as any)?.data || []) as any[]}
        canReviewPayments={isOwnerOrAdmin}
        initialSettings={(settingsRes as any)?.data?.value || {}}
        initialRevision={Number((settingsRes as any)?.data?.workspace_revision ?? 0)}
        providerStatus={providers}
        people={((peopleRes as any)?.data || []) as any[]}
        canEditConfig={isOwnerOrAdmin}
      />
    </>
  );
}
