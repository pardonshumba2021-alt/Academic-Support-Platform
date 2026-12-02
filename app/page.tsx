import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import ServiceCard from "@/components/ServiceCard";
import { Search, ShieldCheck, BookOpen, BarChart3, PenLine, CheckCircle2, Users } from "lucide-react";

export default async function Home() {
  const supabase = createClient();
  const { data: services } = await supabase.from("services").select("*").eq("is_active", true).limit(6);
  return (
    <div>
      {/* HERO */}
      <section className="bg-gradient-to-br from-navy to-navy-light text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 md:py-24">
          <p className="text-amber font-semibold tracking-wide text-sm">ACADEMIC SUPPORT PLATFORM • HARARE, ZIMBABWE</p>
          <h1 className="text-4xl md:text-6xl font-bold leading-tight mt-3">Learn with confidence.<br/>Study with integrity.</h1>
          <p className="mt-4 text-lg text-white/80 max-w-2xl">Tutoring, research guidance, statistics & data-analysis instruction, academic writing support, and study skills — for student-authored work only. No ghostwriting. No fake citations. No shortcuts.</p>
          <form action="/services" className="mt-8 flex max-w-xl bg-white rounded-full p-1.5">
            <label htmlFor="q" className="sr-only">Search services</label>
            <input id="q" name="q" placeholder="What do you need help with?" className="flex-1 px-4 text-slate-800 rounded-full outline-none" />
            <button className="bg-teal text-white px-6 py-2.5 rounded-full font-semibold flex items-center gap-2"><Search className="w-4 h-4" />Search</button>
          </form>
          <div className="flex flex-wrap gap-3 mt-6 text-sm">
            <Link href="/services" className="bg-amber text-navy px-5 py-2.5 rounded-full font-bold">Browse Services</Link>
            <Link href="/dashboard/orders/new" className="border border-white/40 px-5 py-2.5 rounded-full">Start an Enquiry</Link>
          </div>
          <p className="text-xs text-white/50 mt-6">Prices & turnaround: [PLACEHOLDER — OWNER TO CONFIRM] • No grades or detector outcomes promised.</p>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="mx-auto max-w-7xl px-4 py-14">
        <h2 className="text-2xl font-bold text-navy">How it works</h2>
        <div className="grid md:grid-cols-3 gap-6 mt-6">
          {[
            { n: "1", t: "Tell us what you're learning", d: "Service, level, subject, deadline — with integrity acknowledgement." },
            { n: "2", t: "Get matched & quoted", d: "Staff confirm feasibility, price (from approved rules), and your tutor/analyst." },
            { n: "3", t: "Learn with feedback", d: "Sessions, instructional feedback, progress notes — your work stays yours." },
          ].map(s => (
            <div key={s.n} className="border rounded-xl p-6"><span className="w-10 h-10 rounded-full bg-teal text-white flex items-center justify-center font-bold">{s.n}</span><h3 className="font-bold mt-3">{s.t}</h3><p className="text-sm text-slate-600 mt-1">{s.d}</p></div>
          ))}
        </div>
      </section>

      {/* SERVICES */}
      <section className="bg-grey-light py-14">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex justify-between items-end"><h2 className="text-2xl font-bold text-navy">Our Services</h2><Link href="/services" className="text-teal font-semibold">View all →</Link></div>
          <div className="grid md:grid-cols-3 gap-6 mt-6">
            {(services || []).map((s: any) => <ServiceCard key={s.id} service={s} />)}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8 text-center">
            {[{ icon: ShieldCheck, t: "Integrity First" }, { icon: BookOpen, t: "Student-Authored" }, { icon: BarChart3, t: "Data Skills" }, { icon: Users, t: "Human Support" }].map(x => (
              <div key={x.t} className="bg-white rounded-xl p-4"><x.icon className="w-6 h-6 mx-auto text-teal" /><p className="text-sm font-semibold mt-2">{x.t}</p></div>
            ))}
          </div>
        </div>
      </section>

      {/* FOUNDERS STRIP */}
      <section className="mx-auto max-w-7xl px-4 py-14">
        <h2 className="text-2xl font-bold text-navy">Founded by</h2>
        <div className="grid md:grid-cols-2 gap-6 mt-6">
          <div className="border rounded-xl p-6"><h3 className="font-bold text-lg">Pardon Shumba</h3><p className="text-sm text-slate-600 mt-1">Social Work & Development Practitioner, Hurungwe District, Mashonaland West. University of Zimbabwe BSW (Hons) 2.1. Community development, humanitarian programming, monitoring & evaluation.</p><p className="text-xs text-slate-400 mt-2">Biography pending founder review.</p></div>
          <div className="border rounded-xl p-6"><h3 className="font-bold text-lg">Tatenda Makuvaza</h3><p className="text-sm text-slate-600 mt-1">Forensic Accounting BSc (Hons) 2.1, University of Zimbabwe. Audit, fraud analytics, financial risk, research & data analysis.</p><p className="text-xs text-slate-400 mt-2">Biography pending founder review.</p></div>
        </div>
        <Link href="/founders" className="inline-block mt-6 bg-navy text-white px-5 py-2.5 rounded font-semibold">Meet the Founders →</Link>
      </section>

      {/* INTEGRITY BANNER */}
      <section className="bg-teal-light py-10">
        <div className="mx-auto max-w-7xl px-4 flex flex-col md:flex-row gap-4 items-start">
          <ShieldCheck className="w-8 h-8 text-teal shrink-0" />
          <div><h2 className="font-bold text-navy">We never do your work for you</h2><p className="text-sm text-slate-700 mt-1">No ghostwriting, contract cheating, fabricated data/citations, impersonation, or detector evasion. Every service explains its learning purpose, inclusions, exclusions, and your responsibilities. <Link href="/integrity-policy" className="text-teal font-semibold underline">Read our Integrity Policy →</Link></p></div>
        </div>
      </section>
    </div>
  );
}
