import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import ServiceCard from "@/components/ServiceCard";
import SocialLinksRow from "@/components/SocialLinks";
import { Search, ShieldCheck, BookOpen, BarChart3, Users, MessageCircle, CreditCard, Globe, Bot } from "lucide-react";
import { WHATSAPP_LINK, PAYMENT_METHODS } from "@/lib/constants";

export default async function Home() {
  const supabase = createClient();
  const { data: services } = await supabase.from("services").select("*").eq("is_active", true).limit(6);
  const { data: settings } = await supabase.from("site_settings").select("*").in("key", ["social_links"]);
  const socialLinks = settings?.find((s: any) => s.key === "social_links")?.value;
  return (
    <div>
      <section className="bg-gradient-to-br from-navy to-navy-light text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 md:py-24">
          <p className="text-amber font-semibold tracking-wide text-sm">ACADEMIC SUPPORT PLATFORM • HARARE, ZIMBABWE • SERVING STUDENTS WORLDWIDE 🌍</p>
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
            <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="bg-[#25D366] text-white px-5 py-2.5 rounded-full font-bold flex items-center gap-2"><MessageCircle className="w-4 h-4" /> WhatsApp Us</a>
          </div>
          <div className="mt-8"><p className="text-xs text-white/60 mb-2">Follow us:</p><SocialLinksRow links={socialLinks} /></div>
          <p className="text-xs text-white/50 mt-6">Prices & turnaround: [PLACEHOLDER — OWNER TO CONFIRM] • No grades or detector outcomes promised.</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14">
        <h2 className="text-2xl font-bold text-navy">How it works</h2>
        <div className="grid md:grid-cols-3 gap-6 mt-6">
          {[{ n: "1", t: "Tell us what you're learning", d: "Service, level, subject, deadline — with integrity acknowledgement." }, { n: "2", t: "Get matched & quoted", d: "Staff confirm feasibility, price (from approved rules), and your tutor/analyst." }, { n: "3", t: "Learn with feedback", d: "Sessions, instructional feedback, progress notes — your work stays yours." }].map(s => (
            <div key={s.n} className="border rounded-xl p-6"><span className="w-10 h-10 rounded-full bg-teal text-white flex items-center justify-center font-bold">{s.n}</span><h3 className="font-bold mt-3">{s.t}</h3><p className="text-sm text-slate-600 mt-1">{s.d}</p></div>
          ))}
        </div>
      </section>

      <section className="bg-grey-light py-14">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex justify-between items-end"><h2 className="text-2xl font-bold text-navy">Our Services</h2><Link href="/services" className="text-teal font-semibold">View all →</Link></div>
          <div className="grid md:grid-cols-3 gap-6 mt-6">{(services || []).map((s: any) => <ServiceCard key={s.id} service={s} />)}</div>
        </div>
      </section>

      {/* PAYMENTS */}
      <section className="mx-auto max-w-7xl px-4 py-14">
        <div className="flex items-center gap-3"><CreditCard className="w-7 h-7 text-teal" /><h2 className="text-2xl font-bold text-navy">Payment Options — Local & International</h2></div>
        <p className="text-slate-600 mt-2">Pay in USD, ZWL, EUR or GBP. Manual reference verification for EcoCash, InnBucks & bank transfers. Card/PayPal disabled until verified.</p>
        <div className="grid md:grid-cols-3 gap-4 mt-6">
          {PAYMENT_METHODS.slice(0,3).map(p => (
            <div key={p.id} className="border rounded-xl p-5 bg-white"><p className="font-bold text-navy">{p.name}</p><p className="text-sm text-slate-600 mt-1">{p.desc}</p><p className="text-xs mt-2"><span className="bg-teal-light px-2 py-1 rounded-full">{p.currency}</span></p><p className="text-xs text-slate-500 mt-2">{p.status}</p></div>
          ))}
        </div>
        <Link href="/payments" className="inline-block mt-6 bg-navy text-white px-5 py-2.5 rounded font-semibold">See All Payment Options →</Link>
      </section>

      {/* AI + GLOBAL */}
      <section className="bg-teal-light py-12">
        <div className="mx-auto max-w-7xl px-4 grid md:grid-cols-2 gap-8">
          <div className="bg-white rounded-xl p-6 border">
            <Bot className="w-8 h-8 text-teal" /><h2 className="font-bold text-navy text-xl mt-2">Meet our AI Assistant 🤖</h2>
            <p className="text-sm text-slate-600 mt-2">Tap the navy chat button (bottom right) — it welcomes you, explains services, pricing, payments, and helps you contact us via WhatsApp. It identifies itself as AI and never writes your assignments.</p>
            <Link href="/ai" className="inline-block mt-4 bg-teal text-white px-4 py-2 rounded font-semibold text-sm">Try AI Assistant →</Link>
          </div>
          <div className="bg-white rounded-xl p-6 border">
            <Globe className="w-8 h-8 text-teal" /><h2 className="font-bold text-navy text-xl mt-2">Serving Students Worldwide 🌍</h2>
            <p className="text-sm text-slate-600 mt-2">Zimbabwe • Africa • International — online, flexible time zones. Languages: English, Shona, Kiswahili, Chinese [CONFIRM]. Currencies: USD/ZWL/EUR/GBP.</p>
            <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="inline-block mt-4 bg-[#25D366] text-white px-4 py-2 rounded font-semibold text-sm">💬 Chat on WhatsApp</a>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14">
        <h2 className="text-2xl font-bold text-navy">Founded by</h2>
        <div className="grid md:grid-cols-2 gap-6 mt-6">
          <div className="border rounded-xl p-6"><h3 className="font-bold text-lg">Pardon Shumba</h3><p className="text-sm text-slate-600 mt-1">Social Work & Development Practitioner, Hurungwe, Mashonaland West. University of Zimbabwe BSW (Hons) 2.1.</p><Link href="/founders" className="text-teal font-semibold text-sm mt-2 inline-block">Full background →</Link></div>
          <div className="border rounded-xl p-6"><h3 className="font-bold text-lg">Tatenda Makuvaza</h3><p className="text-sm text-slate-600 mt-1">Forensic Accounting BSc (Hons) 2.1, University of Zimbabwe. Audit, fraud analytics, data analysis.</p><Link href="/founders" className="text-teal font-semibold text-sm mt-2 inline-block">Full background →</Link></div>
        </div>
      </section>

      <section className="bg-teal-light py-10">
        <div className="mx-auto max-w-7xl px-4 flex flex-col md:flex-row gap-4 items-start">
          <ShieldCheck className="w-8 h-8 text-teal shrink-0" />
          <div><h2 className="font-bold text-navy">We never do your work for you</h2><p className="text-sm text-slate-700 mt-1">No ghostwriting, contract cheating, fabricated data/citations, impersonation, or detector evasion. <Link href="/integrity-policy" className="text-teal font-semibold underline">Read our Integrity Policy →</Link></p></div>
        </div>
      </section>
    </div>
  );
}
