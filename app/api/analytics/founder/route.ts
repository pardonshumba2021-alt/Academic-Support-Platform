import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loadFounderDashboardWithClient } from "@/lib/analytics/founder-loader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("full_name,role,is_suspended")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || profile.is_suspended || !["owner", "admin"].includes(String(profile.role))) {
    return NextResponse.json({ error: "Founder or Admin access required" }, { status: 403 });
  }

  const data = await loadFounderDashboardWithClient(supabase, profile);
  return NextResponse.json(data, {
    status: 200,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
