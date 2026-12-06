import { workspaceAccess } from "@/lib/workspace/access";
import { getNotificationProviderStatus } from "@/lib/notifications/dispatcher";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import NotificationsCentre from "@/components/workspace/NotificationsCentre";

export const metadata = { title: "Finance Notifications & Payment Proofs" };

export default async function FinanceNotificationsPage() {
  const { supabase, user } = await workspaceAccess(["owner", "admin", "finance"]);
  const [inboxRes, dispatchRes, paymentsRes] = await Promise.all([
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
      .limit(80),
    supabase
      .from("payment_submissions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return (
    <>
      <ModuleHeading
        section="FINANCE WORKSPACE"
        title="Notifications & Payment Proofs"
        description="Review submitted student proof-of-payment receipts (EcoCash, OneMoney, InnBucks, POSB, bank, PayPal), approve or reject them, notify students, and enable device alerts."
      />
      <NotificationsCentre
        mode="staff"
        initialInbox={(inboxRes.data || []) as any[]}
        initialDispatches={(dispatchRes.data || []) as any[]}
        initialPayments={(paymentsRes.data || []) as any[]}
        canReviewPayments
        providerStatus={getNotificationProviderStatus()}
        canEditConfig={false}
      />
    </>
  );
}
