"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const hasErrorParam = searchParams.has("error");
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState(
    hasErrorParam
      ? "This reset link is invalid or expired. Request a new link, then open it in the browser where you requested it."
      : "Checking reset session…",
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (hasErrorParam) return;
    let active = true;
    createClient()
      .auth.getUser()
      .then(({ data, error }) => {
        if (!active) return;
        setReady(Boolean(data.user) && !error);
        setMessage(
          data.user && !error
            ? "Choose a new, unique password."
            : "No reset session found. Request a new password reset link.",
        );
      })
      .catch(() => {
        if (active) setMessage("Unable to check your reset session. Please try again.");
      });
    return () => {
      active = false;
    };
  }, [hasErrorParam]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 12) {
      setMessage("Use at least 12 characters.");
      return;
    }
    if (password !== confirmation) {
      setMessage("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setMessage(error.message);
        return;
      }
      setReady(false);
      setPassword("");
      setConfirmation("");
      const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
      setMessage(
        signOutError
          ? "Password changed, but other sessions could not be revoked. Ask the project administrator to revoke existing sessions, then log in with the new password."
          : "Password changed and refresh sessions revoked. You can now log in with your new password. Existing access tokens may remain valid until they expire.",
      );
    } catch {
      setMessage("Could not complete the request. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-bold text-navy">Choose a new password</h1>
      <p className="my-4 text-sm" role="status">
        {message}
      </p>
      {ready && (
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-semibold">
            New password
            <input
              type="password"
              required
              minLength={12}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border rounded px-3 py-2 mt-1 font-normal"
            />
          </label>
          <label className="block text-sm font-semibold">
            Confirm password
            <input
              type="password"
              required
              minLength={12}
              autoComplete="new-password"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              className="w-full border rounded px-3 py-2 mt-1 font-normal"
            />
          </label>
          <button
            disabled={loading}
            className="w-full bg-navy text-white py-3 rounded font-bold disabled:opacity-60"
          >
            {loading ? "Saving…" : "Save new password"}
          </button>
        </form>
      )}
      <p className="mt-5 text-sm">
        <Link className="text-teal underline" href="/forgot-password">
          Request another reset link
        </Link>{" "}
        ·{" "}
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

export default function ResetPassword() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-16">
          <h1 className="text-2xl font-bold text-navy">Choose a new password</h1>
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
