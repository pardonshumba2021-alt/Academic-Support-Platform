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

export default function AdminTestimonials() {
  const [items, setItems] = useState<any[]>([]);
  const [form, setForm] = useState({ name: "", role: "", service: "", quote: "", rating: 5 });
  const [msg, setMsg] = useState("");
  const supabase = createClient();

  async function load() { const { data } = await supabase.from("testimonials").select("*").order("created_at", { ascending: false }); setItems(data || []); }
  useEffect(() => { load(); }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("testimonials").insert({ ...form, is_active: true, is_placeholder: false });
    setMsg(error ? error.message : "✅ Testimonial added! It will appear on /testimonials instantly.");
    if (!error) { setForm({ name: "", role: "", service: "", quote: "", rating: 5 }); load(); }
  }
  async function toggle(id: string, active: boolean) { await supabase.from("testimonials").update({ is_active: !active }).eq("id", id); load(); }
  async function remove(id: string) { if (confirm("Delete this testimonial?")) { await supabase.from("testimonials").delete().eq("id", id); load(); } }

  return (
    <DashboardLayout title="Administrator" nav={nav}>
      <h1 className="text-2xl font-bold text-navy">Testimonials — Editable</h1>
      <p className="text-sm text-slate-600 mt-1">Add, edit, publish/unpublish real consented testimonials. Never publish fake reviews.</p>
      <form onSubmit={add} className="border rounded-xl p-6 mt-6 space-y-3 max-w-2xl bg-white">
        <div className="grid md:grid-cols-2 gap-3">
          <div><label className="text-sm font-semibold">Student Name</label><input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} className="w-full border rounded px-3 py-2 mt-1" /></div>
          <div><label className="text-sm font-semibold">Role (e.g. Undergraduate)</label><input value={form.role} onChange={e=>setForm({...form,role:e.target.value})} className="w-full border rounded px-3 py-2 mt-1" /></div>
        </div>
        <div><label className="text-sm font-semibold">Service Used</label><input value={form.service} onChange={e=>setForm({...form,service:e.target.value})} className="w-full border rounded px-3 py-2 mt-1" placeholder="Tutoring and Module Coaching" /></div>
        <div><label className="text-sm font-semibold">Testimonial Quote</label><textarea required value={form.quote} onChange={e=>setForm({...form,quote:e.target.value})} rows={3} className="w-full border rounded px-3 py-2 mt-1" /></div>
        <div><label className="text-sm font-semibold">Rating (1-5)</label><select value={form.rating} onChange={e=>setForm({...form,rating:Number(e.target.value)})} className="w-full border rounded px-3 py-2 mt-1">{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} stars</option>)}</select></div>
        <button className="bg-teal text-white px-6 py-3 rounded font-bold w-full">Add Testimonial</button>
        {msg && <p className="text-sm">{msg}</p>}
      </form>
      <div className="space-y-3 mt-8">
        {items.map(t => (
          <div key={t.id} className="border rounded-xl p-4 bg-white flex flex-wrap justify-between gap-3">
            <div><p className="font-bold">{t.name} {t.is_placeholder && <span className="text-xs bg-amber/20 px-2 py-0.5 rounded-full">PLACEHOLDER</span>}</p><p className="text-sm text-slate-600">"{t.quote}"</p><p className="text-xs text-slate-400">{t.role} • {t.service} • {t.is_active ? "Published" : "Hidden"}</p></div>
            <div className="flex gap-2 h-fit"><button onClick={()=>toggle(t.id,t.is_active)} className="border px-3 py-1.5 rounded text-xs font-bold">{t.is_active?"Hide":"Publish"}</button><button onClick={()=>remove(t.id)} className="bg-red-50 text-red-600 border border-red-200 px-3 py-1.5 rounded text-xs font-bold">Delete</button></div>
          </div>
        ))}
      </div>
    </DashboardLayout>
  );
}
