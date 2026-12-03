"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
export default function Login() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const supabase = createClient();
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (authError) { setError(authError.message); return; }
      const {data:profile,error:profileError}=await supabase.from("profiles").select("role,is_suspended").eq("id",data.user.id).maybeSingle();
      if(profileError||!profile){setError(`Your password was accepted, but profile access failed (${profileError?.code||"missing profile"}). Contact the project administrator.`);return;}
      if(profile.is_suspended){await supabase.auth.signOut();setError("Your account is suspended. Contact the project administrator.");return;}
      const route=profile.role==="owner"||profile.role==="admin"?"/admin/founder":profile.role==="finance"?"/finance":profile.role==="tutor"?"/tutor":profile.role==="reviewer"?"/reviewer":"/dashboard";
      window.location.assign(route);
    } catch { setError("Unable to complete login. Check your connection and try again."); }
  }
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-bold text-navy">Login</h1>
      <form onSubmit={submit} className="space-y-4 mt-6">
        <div><label className="font-semibold text-sm">Email</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} className="w-full border rounded px-3 py-2 mt-1" /></div>
        <div><label className="font-semibold text-sm">Password</label><input type="password" required value={password} onChange={e=>setPassword(e.target.value)} className="w-full border rounded px-3 py-2 mt-1" /></div>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button className="w-full bg-navy text-white py-3 rounded font-bold">Login</button>
      </form>
      <p className="text-sm mt-4">No account? <a href="/register" className="text-teal underline">Register</a> • <a href="/forgot-password" className="text-teal underline">Forgot password?</a></p>
    </div>
  );
}
