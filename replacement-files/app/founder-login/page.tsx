"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ShieldCheck, Lock } from "lucide-react";
export default function FounderLogin() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [loading, setLoading] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(), password,
      });
      if (authError) { setError(authError.message); return; }
      if (!data.user) { setError("No user session was returned. Please try again."); return; }
      const { data: profile, error: profileError } = await supabase.from("profiles")
        .select("role, is_suspended").eq("id", data.user.id).maybeSingle();
      // Do not misreport a database failure as an unknown account role.
      if (profileError) {
        setError(profileError.code === "42P17"
          ? "Your password was accepted, but the database has a recursive profiles permission policy (42P17). The project administrator must apply repair_founder_access.sql."
          : `Your password was accepted, but the profile permission check failed (code: ${profileError.code || "unavailable"}). Contact the project administrator.`);
        return;
      }
      if (!profile) { setError("Your password was accepted, but your profile is missing. Contact the project administrator."); return; }
      if (profile.is_suspended) { await supabase.auth.signOut(); setError("This account is suspended. Contact the project administrator."); return; }
      if (!["owner", "admin"].includes(profile.role)) {
        await supabase.auth.signOut();
        setError("Access denied: this account does not have founder/admin permissions."); return;
      }
      // Full navigation avoids reusing a prefetched unauthenticated server page.
      window.location.assign("/admin/founder");
    } catch {
      setError("Unable to complete login. Check your connection and the deployed Supabase configuration, then try again.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="bg-navy text-white rounded-2xl p-6 text-center">
        <ShieldCheck className="w-12 h-12 mx-auto text-amber" />
        <h1 className="text-2xl font-bold mt-3">Founder Login</h1>
        <p className="text-white/70 text-sm mt-1">Secure access for Pardon Shumba & Tatenda Makuvaza — full monitoring of all activities.</p>
      </div>
      <form onSubmit={submit} className="space-y-4 mt-6 border rounded-2xl p-6 bg-white">
        <div><label className="font-semibold text-sm flex items-center gap-1"><Lock className="w-3 h-3" /> Registered Founder Email</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="pardonshumba2021@gmail.com or tatendamakuvaza3@gmail.com" className="w-full border rounded px-3 py-2 mt-1" /></div>
        <div><label className="font-semibold text-sm">Password</label><input type="password" required value={password} onChange={e=>setPassword(e.target.value)} className="w-full border rounded px-3 py-2 mt-1" /></div>
        {error && <p className="text-red-600 text-sm bg-red-50 border border-red-200 rounded p-3">{error}</p>}
        <button disabled={loading} className="w-full bg-navy text-white py-3 rounded font-bold">{loading ? "Verifying…" : "Secure Founder Login →"}</button>
        <p className="text-xs text-slate-500 text-center">🔒 Never share credentials. MFA is recommended for owners.</p>
      </form>
      <div className="text-center mt-4 text-sm"><a href="/login" className="text-teal underline">Student Login →</a> • <a href="/forgot-password" className="text-teal underline">Forgot password?</a></div>
      <div className="bg-amber/10 border border-amber rounded-xl p-4 mt-6 text-xs text-slate-700">
        Founder access requires an existing verified account and an owner/admin profile provisioned by the project administrator. Never run password-reset SQL or use shared default passwords.
      </div>
    </div>
  );
}
