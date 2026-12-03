"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function Forgot() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setMsg("");
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/auth/callback`,
      });
      setMsg(error ? error.message : "If the account is eligible, a reset email will arrive. Open the link in this same browser to choose a new password.");
    } catch { setMsg("Unable to request a reset. Check your connection and try again."); }
    finally { setLoading(false); }
  }
  return <div className="mx-auto max-w-md px-4 py-16">
    <h1 className="text-2xl font-bold text-navy">Reset Password</h1>
    <form onSubmit={submit} className="space-y-4 mt-6">
      <label className="block">Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} className="w-full border rounded px-3 py-2" autoComplete="email" /></label>
      <button disabled={loading} className="w-full bg-navy text-white py-3 rounded font-bold">{loading ? "Sending…" : "Send Reset Link"}</button>
      {msg && <p className="text-sm" role="status">{msg}</p>}
    </form>
  </div>;
}
