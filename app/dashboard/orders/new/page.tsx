"use client";
import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
export default function NewOrder() {
  const [services, setServices] = useState<any[]>([]); const [msg, setMsg] = useState("");
  useEffect(() => { createClient().from("services").select("*").eq("is_active", true).then(({ data }) => setServices(data || [])); }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const fd = new FormData(e.currentTarget);
    if (!fd.get("integrity_ack")) { setMsg("You must acknowledge the Integrity Policy."); return; }
    const supabase = createClient(); const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setMsg("Please login first."); return; }
    const { error } = await supabase.from("orders").insert({ student_id: user.id, service_id: fd.get("service_id"), academic_level: fd.get("level"), subject: fd.get("subject"), requested_support: fd.get("support"), deadline: fd.get("deadline"), referencing_style: fd.get("ref"), instructions: fd.get("instructions"), status: "submitted" });
    setMsg(error ? error.message : "Enquiry submitted! Staff will confirm feasibility & quote. Turnaround is not confirmed until staff accept.");
  }
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold text-navy">New Enquiry / Order</h1>
      <form onSubmit={submit} className="space-y-4 mt-6 border rounded-xl p-6">
        <div><label className="font-semibold text-sm">Service</label><select name="service_id" required className="w-full border rounded px-3 py-2 mt-1">{services.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select></div>
        <div className="grid md:grid-cols-2 gap-4">
          <div><label className="font-semibold text-sm">Academic Level</label><select name="level" className="w-full border rounded px-3 py-2 mt-1"><option>Secondary</option><option>Undergraduate</option><option>Postgraduate</option></select></div>
          <div><label className="font-semibold text-sm">Subject</label><input name="subject" required className="w-full border rounded px-3 py-2 mt-1" /></div>
        </div>
        <div><label className="font-semibold text-sm">Requested Support</label><input name="support" required className="w-full border rounded px-3 py-2 mt-1" placeholder="e.g. Tutoring in statistics, research guidance..." /></div>
        <div className="grid md:grid-cols-2 gap-4">
          <div><label className="font-semibold text-sm">Deadline</label><input name="deadline" type="date" required className="w-full border rounded px-3 py-2 mt-1" /></div>
          <div><label className="font-semibold text-sm">Referencing Style</label><select name="ref" className="w-full border rounded px-3 py-2 mt-1"><option>Harvard</option><option>APA</option><option>MLA</option><option>Chicago</option><option>Other</option></select></div>
        </div>
        <div><label className="font-semibold text-sm">Instructions</label><textarea name="instructions" rows={4} className="w-full border rounded px-3 py-2 mt-1" /></div>
        <div className="bg-amber/10 border border-amber rounded p-4 text-sm">
          <label className="flex gap-2"><input type="checkbox" name="integrity_ack" required className="mt-1" /><span>I acknowledge the <a href="/integrity-policy" className="underline text-teal">Academic Integrity Policy v0.1 [PLACEHOLDER]</a> and Privacy Notice. I understand the platform supports my learning and my authorship — it will not write assessed work for me.</span></label>
        </div>
        <p className="text-xs text-slate-500">Price estimate only from approved pricing rules [PLACEHOLDER]. Final quote after staff review. Currency/inclusions/fees shown on quote.</p>
        <button className="w-full bg-teal text-white py-3 rounded font-bold">Submit Enquiry</button>
        {msg && <p className="text-sm">{msg}</p>}
      </form>
    </div>
  );
}
