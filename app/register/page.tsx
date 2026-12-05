"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setMsg("Please enter your full name.");
      setIsError(true);
      return;
    }
    if (password.length < 8) {
      setMsg("Use a password of at least 8 characters.");
      setIsError(true);
      return;
    }
    setLoading(true);
    setMsg("");
    setIsError(false);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: { full_name: cleanName },
          emailRedirectTo: `${window.location.origin}/auth/callback?type=signup`,
        },
      });
      if (error) {
        setMsg(error.message);
        setIsError(true);
        return;
      }
      setPassword("");
      setMsg("Account request submitted. Check your inbox to verify your email, then log in.");
      setIsError(false);
    } catch {
      setMsg("Unable to register right now. Check your connection and try again.");
      setIsError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-bold text-navy">Create Account</h1>
      <form onSubmit={submit} className="space-y-4 mt-6">
        <div>
          <label htmlFor="reg-name" className="font-semibold text-sm">
            Full Name
          </label>
          <input
            id="reg-name"
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
            disabled={loading}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border rounded px-3 py-2 mt-1"
          />
        </div>
        <div>
          <label htmlFor="reg-email" className="font-semibold text-sm">
            Email
          </label>
          <input
            id="reg-email"
            type="email"
            required
            autoComplete="email"
            disabled={loading}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border rounded px-3 py-2 mt-1"
          />
        </div>
        <div>
          <label htmlFor="reg-password" className="font-semibold text-sm">
            Password
          </label>
          <input
            id="reg-password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            disabled={loading}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border rounded px-3 py-2 mt-1"
          />
          <p className="text-xs text-slate-500 mt-1">At least 8 characters.</p>
        </div>
        <button
          disabled={loading}
          className="w-full bg-teal text-white py-3 rounded font-bold disabled:opacity-60"
        >
          {loading ? "Creating account…" : "Register"}
        </button>
        {msg && (
          <p
            role={isError ? "alert" : "status"}
            className={`text-sm rounded p-3 border ${
              isError
                ? "text-red-700 bg-red-50 border-red-200"
                : "text-teal-dark bg-teal-light border-teal/30"
            }`}
          >
            {msg}
          </p>
        )}
      </form>
      <p className="text-sm mt-4">
        Already have an account?{" "}
        <Link href="/login" className="text-teal underline">
          Login
        </Link>
      </p>
    </div>
  );
}
