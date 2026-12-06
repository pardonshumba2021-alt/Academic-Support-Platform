import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getNotificationProviderStatus } from "@/lib/notifications/dispatcher";

export const runtime = "nodejs";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const { data: prof } = await supabase
    .from("profiles")
    .select("role,is_suspended")
    .eq("id", user.id)
    .maybeSingle();
  if (
    !prof ||
    prof.is_suspended ||
    ![
      "owner",
      "admin",
      "manager",
      "operations",
      "support",
      "finance",
      "reviewer",
      "tutor",
      "editor",
      "researcher",
    ].includes(prof.role)
  ) {
    return NextResponse.json({ error: "Staff access required" }, { status: 403 });
  }
  return NextResponse.json({
    ok: true,
    providers: getNotificationProviderStatus(),
    vapidPublicKeyConfigured: Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()),
  });
}
