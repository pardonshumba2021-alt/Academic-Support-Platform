"use client";
import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { createClient } from "@/lib/supabase/client";
import { SOCIAL_DEFAULTS } from "@/lib/constants";

export default function Settings() {
  const [links, setLinks] = useState<any>({ ...SOCIAL_DEFAULTS });
  const [flags, setFlags] = useState({ payments_enabled: false, ai_enabled: false, similarity_enabled: false, notifications_enabled: false });
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const s = createClient();
    s.from("site_settings").select("*").in("key", ["social_links", "feature_flags"]).then(({ data }) => {
      data?.forEach((r: any) => { if (r.key === "social_links") setLinks({ ...SOCIAL_DEFAULTS, ...r.value }); if (r.key === "feature_flags") setFlags(r.value); });
    });
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault(); const s = createClient();
    await s.from("site_settings").upsert({ key: "social_links", value: links }, { onConflict: "key" });
    await s.from("site_settings").upsert({ key: "feature_flags", value: flags }, { onConflict: "key" });
    setMsg("Saved! Footer & header updated instantly.");
  }
  const fields = ["linkedin", "tiktok", "facebook", "github", "x", "instagram", "youtube", "whatsapp", "website", "email"] as const;
  return (
    <DashboardLayout title="Administrator">
      <h1 className="text-2xl font-bold text-navy">Settings & Social Links</h1>
      <p className="text-sm text-slate-600 mt-1">Paste your real LinkedIn, TikTok, Facebook, GitHub and other links here — they appear in the footer & header automatically. No code needed.</p>
      <form onSubmit={save} className="space-y-6 mt-6 max-w-2xl">
        <section className="border rounded-xl p-6">
          <h2 className="font-bold">🔗 Social Links</h2>
          <div className="space-y-3 mt-4">
            {fields.map(f => (
              <div key={f}><label className="text-sm font-semibold capitalize">{f}</label><input value={links[f] || ""} onChange={e => setLinks({ ...links, [f]: e.target.value })} placeholder={`https://.../${f}`} className="w-full border rounded px-3 py-2 mt-1" /></div>
            ))}
          </div>
        </section>
        <section className="border rounded-xl p-6">
          <h2 className="font-bold">⚙️ Feature Flags (keep OFF until approved)</h2>
          {(Object.keys(flags) as (keyof typeof flags)[]).map(k => (
            <label key={k} className="flex items-center gap-2 mt-3 text-sm"><input type="checkbox" checked={flags[k]} onChange={e => setFlags({ ...flags, [k]: e.target.checked })} />{k} — <span className="text-slate-500">disabled until owner/provider/legal approval</span></label>
          ))}
        </section>
        <button className="bg-teal text-white px-6 py-3 rounded font-bold">Save Settings</button>
        {msg && <p className="text-sm text-teal">{msg}</p>}
      </form>
    </DashboardLayout>
  );
}
