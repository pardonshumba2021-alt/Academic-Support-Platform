import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/founder-login");
  const { data: profile, error } = await supabase.from("profiles")
    .select("role, is_suspended").eq("id", user.id).maybeSingle();
  if (error) {
    return <div className="mx-auto max-w-xl p-8" role="alert">
      <h1 className="text-xl font-bold">Founder permission check unavailable</h1>
      <p className="mt-3">The database could not read your profile (code: {error.code || "unavailable"}).
        Ask the project administrator to check profiles RLS policies. This is not necessarily a password problem.</p>
      <a href="/founder-login" className="underline">Return to Founder Login</a>
    </div>;
  }
  if (!profile || profile.is_suspended || !["owner", "admin"].includes(profile.role)) {
    return <div className="mx-auto max-w-xl p-8" role="alert">
      <h1 className="text-xl font-bold">Founder access denied</h1>
      <p className="mt-3">An active owner/admin profile is required.</p>
      <a href="/founder-login" className="underline">Return to Founder Login</a>
    </div>;
  }
  return <>{children}</>;
}
