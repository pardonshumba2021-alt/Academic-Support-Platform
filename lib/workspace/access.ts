import "server-only";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import type { Profile } from "@/lib/types";

export async function workspaceAccess(allowed: string[]) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    const founderOnly = allowed.every((r) => r === "owner" || r === "admin");
    redirect(founderOnly ? "/founder-login" : "/login");
  }
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (error) {
    throw new Error(
      `The workspace permission check failed (${error.code || "unavailable"}). Review profiles RLS; do not reset passwords or disable RLS.`,
    );
  }
  if (!user.email_confirmed_at || !profile || profile.is_suspended || !allowed.includes(profile.role)) {
    redirect("/login?reason=workspace_access");
  }
  return { supabase, user, profile: profile as Profile };
}
