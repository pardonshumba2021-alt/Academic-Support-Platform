"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { ShieldCheck, Lock } from "lucide-react";
export default function FounderLogin() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [loading, setLoading] = useState(false);
  const router = useRouter();
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { setError(error.message); setLoading(false); return; }
    // Check owner role
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
    if (profile?.role !== "owner" && profile?.role !== "admin") {
      await supabase.auth.signOut();
      setError("Access denied: Founder Login is for Owners/Admins only. Your account role is '" + (profile?.role || "unknown") + "'. Contact the other founder to promote you.");
      setLoading(false); return;
    }
    router.push("/admin/founder");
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
        <p className="text-xs text-slate-500 text-center">🔒 Session expires automatically • All logins audit-logged • MFA recommended for owners • Never share credentials</p>
      </form>
      <div className="text-center mt-4 text-sm"><a href="/login" className="text-teal underline">Student Login →</a> • <a href="/forgot-password" className="text-teal underline">Forgot password?</a></div>
      <div className="bg-amber/10 border border-amber rounded-xl p-4 mt-6 text-xs text-slate-700">
        <b>First time?</b> Create founder accounts via <code>scripts/create-founders.js</code> or Supabase SQL: <code>UPDATE profiles SET role='owner' WHERE email='you@example.com';</code> See README → Founder Setup.
      </div>
    </div>
  );
}
