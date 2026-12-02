"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
export default function Register() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [name, setName] = useState(""); const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) { setMsg(error.message); return; }
    if (data.user) await supabase.from("profiles").insert({ id: data.user.id, email, full_name: name, role: "student" });
    setMsg("Account created. Please verify your email, then login.");
  }
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-bold text-navy">Create Account</h1>
      <form onSubmit={submit} className="space-y-4 mt-6">
        <div><label className="font-semibold text-sm">Full Name</label><input required value={name} onChange={e=>setName(e.target.value)} className="w-full border rounded px-3 py-2 mt-1" /></div>
        <div><label className="font-semibold text-sm">Email</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} className="w-full border rounded px-3 py-2 mt-1" /></div>
        <div><label className="font-semibold text-sm">Password</label><input type="password" required value={password} onChange={e=>setPassword(e.target.value)} className="w-full border rounded px-3 py-2 mt-1" /></div>
        <button className="w-full bg-teal text-white py-3 rounded font-bold">Register</button>
        {msg && <p className="text-sm">{msg}</p>}
      </form>
    </div>
  );
}
