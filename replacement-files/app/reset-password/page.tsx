"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ResetPassword() {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("Checking reset session…");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let active = true;
    if (new URLSearchParams(window.location.search).has("error")) {
      setMessage("This reset link is invalid or expired. Request a new link, then open it in the browser where you requested it.");
      return;
    }
    createClient().auth.getUser().then(({ data, error }) => {
      if (!active) return;
      setReady(Boolean(data.user) && !error);
      setMessage(data.user && !error ? "Choose a new, unique password." : "No reset session found. Request a new password reset link.");
    }).catch(() => { if (active) setMessage("Unable to check your reset session. Please try again."); });
    return () => { active = false; };
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 12) { setMessage("Use at least 12 characters."); return; }
    if (password !== confirmation) { setMessage("Passwords do not match."); return; }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) { setMessage(error.message); return; }
      setReady(false); setPassword(""); setConfirmation("");
      const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
      setMessage(signOutError
        ? "Password changed, but other sessions could not be revoked. Ask the project administrator to revoke existing sessions, then log in with the new password."
        : "Password changed and refresh sessions revoked. You can now log in with your new password. Existing access tokens may remain valid until they expire.");
    } catch { setMessage("Could not complete the request. Please try again."); }
    finally { setLoading(false); }
  }
  return <div className="mx-auto max-w-md px-4 py-16">
    <h1 className="text-2xl font-bold text-navy">Choose a new password</h1>
    <p className="my-4 text-sm" role="status">{message}</p>
    {ready && <form onSubmit={submit} className="space-y-4">
      <label className="block">New password<input type="password" required minLength={12} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className="w-full border rounded px-3 py-2" /></label>
      <label className="block">Confirm password<input type="password" required minLength={12} autoComplete="new-password" value={confirmation} onChange={e=>setConfirmation(e.target.value)} className="w-full border rounded px-3 py-2" /></label>
      <button disabled={loading} className="w-full bg-navy text-white py-3 rounded font-bold">{loading ? "Saving…" : "Save new password"}</button>
    </form>}
    <p className="mt-5 text-sm"><a className="underline" href="/forgot-password">Request another reset link</a> · <a className="underline" href="/founder-login">Founder Login</a></p>
  </div>;
}
