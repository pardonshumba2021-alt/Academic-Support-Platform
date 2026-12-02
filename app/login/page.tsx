"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
export default function Login() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState("");
  const router = useRouter();
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message); else router.push("/dashboard");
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
