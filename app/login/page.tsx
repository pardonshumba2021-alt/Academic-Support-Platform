"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function LoginForm() {
  const searchParams = useSearchParams();
  const verified = searchParams.get("verified") === "1";
  const reason = searchParams.get("reason");
  const linkError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const supabase = createClient();
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (authError) {
        setError(authError.message);
        return;
      }
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role,is_suspended")
        .eq("id", data.user.id)
        .maybeSingle();
      if (profileError || !profile) {
        setError(
          `Your password was accepted, but profile access failed (${profileError?.code || "missing profile"}). Contact the project administrator.`,
        );
        return;
      }
      if (profile.is_suspended) {
        await supabase.auth.signOut();
        setError("Your account is suspended. Contact the project administrator.");
        return;
      }
      const route =
        profile.role === "owner" || profile.role === "admin"
          ? "/admin/founder"
          : profile.role === "finance"
            ? "/finance"
            : profile.role === "tutor"
              ? "/tutor"
              : profile.role === "reviewer"
                ? "/reviewer"
                : "/dashboard";
      // Full navigation ensures fresh server cookies & avoids cached unauthenticated layouts.
      window.location.assign(route);
    } catch {
      setError("Unable to complete login. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-bold text-navy">Login</h1>
      {verified && (
        <p
          role="status"
          className="mt-4 text-sm bg-teal-light text-teal-dark border border-teal/30 rounded p-3"
        >
          Email verified. You can now log in with your email and password.
        </p>
      )}
      {reason === "workspace_access" && (
        <p
          role="alert"
          className="mt-4 text-sm bg-amber/10 text-amber-800 border border-amber rounded p-3"
        >
          Your account is either unverified, suspended, or does not have permission to open that
          workspace page.
        </p>
      )}
      {linkError === "invalid_link" && (
        <p role="alert" className="mt-4 text-sm bg-red-50 text-red-700 border border-red-200 rounded p-3">
          That verification link is invalid or expired. Log in or register again to request a new
          link.
        </p>
      )}
      <form onSubmit={submit} className="space-y-4 mt-6">
        <div>
          <label htmlFor="login-email" className="font-semibold text-sm">
            Email
          </label>
          <input
            id="login-email"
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
          <label htmlFor="login-password" className="font-semibold text-sm">
            Password
          </label>
          <input
            id="login-password"
            type="password"
            required
            autoComplete="current-password"
            disabled={loading}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border rounded px-3 py-2 mt-1"
          />
        </div>
        {error && (
          <p role="alert" className="text-red-600 text-sm bg-red-50 border border-red-200 rounded p-3">
            {error}
          </p>
        )}
        <button
          disabled={loading}
          className="w-full bg-navy text-white py-3 rounded font-bold disabled:opacity-60"
        >
          {loading ? "Signing in…" : "Login"}
        </button>
      </form>
      <p className="text-sm mt-4">
        No account?{" "}
        <Link href="/register" className="text-teal underline">
          Register
        </Link>{" "}
        •{" "}
        <Link href="/forgot-password" className="text-teal underline">
          Forgot password?
        </Link>
      </p>
    </div>
  );
}

export default function Login() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-16">
          <h1 className="text-2xl font-bold text-navy">Login</h1>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
