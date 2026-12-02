"use client";
import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { createClient } from "@/lib/supabase/client";

const nav = [
  { href: "/admin/founder", label: "Founder Dashboard" }, { href: "/admin", label: "Admin Overview" },
  { href: "/admin/users", label: "Users & Roles" }, { href: "/admin/services", label: "Services & Prices" },
  { href: "/admin/testimonials", label: "Testimonials" }, { href: "/admin/content", label: "Content" },
  { href: "/admin/settings", label: "Settings & Socials" }, { href: "/admin/audit-logs", label: "Audit Logs" },
];

export default function AdminServices() {
  const [services, setServices] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const supabase = createClient();
  async function load() { const { data } = await supabase.from("services").select("*").order("sort_order"); setServices(data || []); }
  useEffect(() => { load(); }, []);

  async function save(s: any) {
    const { error } = await supabase.from("services").update({
      title: s.title, category: s.category, price_placeholder: s.price_placeholder,
      price_amount: s.price_amount ? Number(s.price_amount) : null,
      currency: s.currency, turnaround_placeholder: s.turnaround_placeholder, is_active: s.is_active
    }).eq("id", s.id);
    setMsg(error ? error.message : `✅ ${s.title} saved! Price is now editable & live on /services.`);
    load();
  }
  function update(id: string, field: string, value: any) { setServices(services.map(s => s.id===id ? {...s,[field]:value} : s)); }

  return (
    <DashboardLayout title="Administrator" nav={nav}>
      <h1 className="text-2xl font-bold text-navy">Services & Editable Prices</h1>
      <p className="text-sm text-slate-600 mt-1">Edit any service's price, currency, turnaround, and visibility. Changes go live instantly on the public site. Prices come from here — never hard-coded.</p>
      <div className="space-y-4 mt-6">
        {services.map(s => (
          <div key={s.id} className="border rounded-xl p-5 bg-white">
            <div className="grid md:grid-cols-2 gap-3">
              <div><label className="text-xs font-bold">Service Title</label><input value={s.title} onChange={e=>update(s.id,"title",e.target.value)} className="w-full border rounded px-3 py-2 mt-1 text-sm" /></div>
              <div><label className="text-xs font-bold">Category</label><input value={s.category} onChange={e=>update(s.id,"category",e.target.value)} className="w-full border rounded px-3 py-2 mt-1 text-sm" /></div>
              <div><label className="text-xs font-bold">Price Display (e.g. $25 / session, or Request Quote)</label><input value={s.price_placeholder || ""} onChange={e=>update(s.id,"price_placeholder",e.target.value)} className="w-full border rounded px-3 py-2 mt-1 text-sm" placeholder="[PLACEHOLDER — EDIT IN ADMIN]" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="text-xs font-bold">Price Amount (numeric)</label><input type="number" step="0.01" value={s.price_amount || ""} onChange={e=>update(s.id,"price_amount",e.target.value)} className="w-full border rounded px-3 py-2 mt-1 text-sm" /></div>
                <div><label className="text-xs font-bold">Currency</label><select value={s.currency} onChange={e=>update(s.id,"currency",e.target.value)} className="w-full border rounded px-3 py-2 mt-1 text-sm">{["USD","ZiG","ZWL","EUR","GBP","ZAR"].map(c=><option key={c}>{c}</option>)}</select></div>
              </div>
              <div><label className="text-xs font-bold">Turnaround</label><input value={s.turnaround_placeholder || ""} onChange={e=>update(s.id,"turnaround_placeholder",e.target.value)} className="w-full border rounded px-3 py-2 mt-1 text-sm" /></div>
              <label className="flex items-center gap-2 text-sm mt-6"><input type="checkbox" checked={s.is_active} onChange={e=>update(s.id,"is_active",e.target.checked)} /> Active (visible on site)</label>
            </div>
            <button onClick={()=>save(s)} className="bg-teal text-white px-5 py-2 rounded font-bold text-sm mt-4">Save {s.title}</button>
          </div>
        ))}
      </div>
      {msg && <p className="text-sm text-teal font-semibold mt-4">{msg}</p>}
    </DashboardLayout>
  );
}
