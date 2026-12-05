"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function Forgot() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMsg("");
    setIsError(false);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/auth/callback`,
      });
      if (error) {
        setMsg(error.message);
        setIsError(true);
      } else {
        setMsg(
          "If the account is eligible, a reset email will arrive. Open the link in this same browser to choose a new password.",
        );
        setIsError(false);
      }
    } catch {
      setMsg("Unable to request a reset. Check your connection and try again.");
      setIsError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-bold text-navy">Reset Password</h1>
      <form onSubmit={submit} className="space-y-4 mt-6">
        <label className="block text-sm font-semibold">
          Email
          <input
            type="email"
            required
            disabled={loading}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border rounded px-3 py-2 mt-1 font-normal"
            autoComplete="email"
          />
        </label>
        <button
          disabled={loading}
          className="w-full bg-navy text-white py-3 rounded font-bold disabled:opacity-60"
        >
          {loading ? "Sending…" : "Send Reset Link"}
        </button>
        {msg && (
          <p
            className={`text-sm rounded p-3 border ${
              isError
                ? "text-red-700 bg-red-50 border-red-200"
                : "text-teal-dark bg-teal-light border-teal/30"
            }`}
            role={isError ? "alert" : "status"}
          >
            {msg}
          </p>
        )}
      </form>
      <p className="mt-5 text-sm">
        <Link className="text-teal underline" href="/login">
          Student Login
        </Link>{" "}
        ·{" "}
        <Link className="text-teal underline" href="/founder-login">
          Founder Login
        </Link>
      </p>
    </div>
  );
}
