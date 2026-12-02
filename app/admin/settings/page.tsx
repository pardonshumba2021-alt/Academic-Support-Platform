"use client";
import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { createClient } from "@/lib/supabase/client";
import { SOCIAL_DEFAULTS, PAYMENT_METHODS } from "@/lib/constants";

export default function Settings() {
  const [links, setLinks] = useState<any>({ ...SOCIAL_DEFAULTS });
  const [flags, setFlags] = useState({ payments_enabled: false, ai_enabled: true, similarity_enabled: false, notifications_enabled: false });
  const [contact, setContact] = useState({ whatsapp: "263787700388", email: "", phone: "" });
  const [founders, setFounders] = useState({ pardon_portfolio: "", tatenda_portfolio: "", pardon_email: "", tatenda_email: "" });
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const s = createClient();
    s.from("site_settings").select("*").in("key", ["social_links", "feature_flags", "contact", "founders"]).then(({ data }) => {
      data?.forEach((r: any) => {
        if (r.key === "social_links") setLinks({ ...SOCIAL_DEFAULTS, ...r.value });
        if (r.key === "feature_flags") setFlags(r.value);
        if (r.key === "contact") setContact(r.value);
        if (r.key === "founders") setFounders(r.value);
      });
    });
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault(); const s = createClient();
    await s.from("site_settings").upsert({ key: "social_links", value: links }, { onConflict: "key" });
    await s.from("site_settings").upsert({ key: "feature_flags", value: flags }, { onConflict: "key" });
    await s.from("site_settings").upsert({ key: "contact", value: contact }, { onConflict: "key" });
    await s.from("site_settings").upsert({ key: "founders", value: founders }, { onConflict: "key" });
    setMsg("✅ Saved! Header, footer, WhatsApp buttons, founders page & AI updated instantly.");
  }
  const fields = ["linkedin", "tiktok", "facebook", "github", "x", "instagram", "youtube", "whatsapp", "website", "email"] as const;
  return (
    <DashboardLayout title="Administrator">
      <h1 className="text-2xl font-bold text-navy">Settings — Socials, WhatsApp, Founders, Payments & AI</h1>
      <p className="text-sm text-slate-600 mt-1">Everything founders need to control — no code. Changes go live instantly in header, footer, contact, founders & AI chatbot.</p>
      <form onSubmit={save} className="space-y-6 mt-6 max-w-2xl">
        <section className="border rounded-xl p-6">
          <h2 className="font-bold">🔗 Social Links (Header + Footer + Contact + Founders)</h2>
          <div className="space-y-3 mt-4">{fields.map(f => <div key={f}><label className="text-sm font-semibold capitalize">{f}</label><input value={links[f] || ""} onChange={e => setLinks({ ...links, [f]: e.target.value })} placeholder={`https://.../${f}`} className="w-full border rounded px-3 py-2 mt-1" /></div>)}</div>
        </section>
        <section className="border rounded-xl p-6">
          <h2 className="font-bold">💬 WhatsApp & Contact</h2>
          <div className="space-y-3 mt-4">
            <div><label className="text-sm font-semibold">WhatsApp Number (international, no +)</label><input value={contact.whatsapp} onChange={e => setContact({ ...contact, whatsapp: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" placeholder="263787700388" /><p className="text-xs text-slate-500 mt-1">Floating WhatsApp button + header + contact all use this number.</p></div>
            <div><label className="text-sm font-semibold">Business Email</label><input value={contact.email} onChange={e => setContact({ ...contact, email: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></div>
            <div><label className="text-sm font-semibold">Phone (call)</label><input value={contact.phone} onChange={e => setContact({ ...contact, phone: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></div>
          </div>
        </section>
        <section className="border rounded-xl p-6">
          <h2 className="font-bold">👥 Founder Portfolio Links & Emails</h2>
          <div className="space-y-3 mt-4">
            <div><label className="text-sm font-semibold">Pardon Portfolio Website URL</label><input value={founders.pardon_portfolio} onChange={e => setFounders({ ...founders, pardon_portfolio: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" placeholder="https://pardonshumba.com" /></div>
            <div><label className="text-sm font-semibold">Tatenda Portfolio Website URL</label><input value={founders.tatenda_portfolio} onChange={e => setFounders({ ...founders, tatenda_portfolio: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" placeholder="https://tatendamakuvaza.com" /></div>
            <div><label className="text-sm font-semibold">Pardon Business Email</label><input value={founders.pardon_email} onChange={e => setFounders({ ...founders, pardon_email: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></div>
            <div><label className="text-sm font-semibold">Tatenda Business Email</label><input value={founders.tatenda_email} onChange={e => setFounders({ ...founders, tatenda_email: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></div>
          </div>
        </section>
        <section className="border rounded-xl p-6">
          <h2 className="font-bold">💳 Payment Methods (listed, gateway disabled)</h2>
          <ul className="text-sm mt-3 space-y-1">{PAYMENT_METHODS.map(p => <li key={p.id}>• <b>{p.name}</b> — {p.currency} — {p.status}</li>)}</ul>
          <p className="text-xs text-slate-500 mt-2">EcoCash, InnBucks, OneMoney, Bank Transfer = manual reference. Card/PayPal disabled until verified. Edit business accounts in finance settings [CONFIRM].</p>
        </section>
        <section className="border rounded-xl p-6">
          <h2 className="font-bold">⚙️ Feature Flags</h2>
          {(Object.keys(flags) as (keyof typeof flags)[]).map(k => <label key={k} className="flex items-center gap-2 mt-3 text-sm"><input type="checkbox" checked={flags[k]} onChange={e => setFlags({ ...flags, [k]: e.target.checked })} />{k}</label>)}
          <p className="text-xs text-slate-500 mt-2">AI chatbot is rule-based (no external provider) — safe to keep ON. Payments gateway & similarity stay OFF until verified/licensed.</p>
        </section>
        <button className="bg-teal text-white px-6 py-3 rounded font-bold w-full">Save All Settings</button>
        {msg && <p className="text-sm text-teal font-semibold">{msg}</p>}
      </form>
    </DashboardLayout>
  );
}
