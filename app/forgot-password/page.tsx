"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
export default function Forgot() {
  const [email, setEmail] = useState(""); const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) { e.preventDefault(); const s = createClient(); const { error } = await s.auth.resetPasswordForEmail(email); setMsg(error ? error.message : "Reset link sent. Check your email."); }
  return <div className="mx-auto max-w-md px-4 py-16"><h1 className="text-2xl font-bold text-navy">Reset Password</h1><form onSubmit={submit} className="space-y-4 mt-6"><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email" className="w-full border rounded px-3 py-2" /><button className="w-full bg-navy text-white py-3 rounded font-bold">Send Reset Link</button>{msg && <p className="text-sm">{msg}</p>}</form></div>;
}
