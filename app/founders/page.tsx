import { FOUNDERS, WHATSAPP_LINK } from "@/lib/constants";
import SocialLinksRow from "@/components/SocialLinks";
import { Linkedin, Globe, Mail, Phone, MessageCircle, GraduationCap, Briefcase, Award, Facebook, Music2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
export const metadata = { title: "Meet the Founders — Pardon Shumba & Tatenda Makuvaza" };

export default async function FoundersPage() {
  const supabase = createClient();
  const { data: settings } = await supabase.from("site_settings").select("*").in("key", ["social_links", "founders"]);
  const socialLinks = settings?.find((s: any) => s.key === "social_links")?.value;
  const fs = settings?.find((s: any) => s.key === "founders")?.value || {};
  const pardonPortfolio = fs.pardon_portfolio || FOUNDERS.pardon.portfolio;
  const tatendaPortfolio = fs.tatenda_portfolio || FOUNDERS.tatenda.portfolio;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">Meet the Founders</h1>
      <p className="text-slate-600 mt-2">Two complementary backgrounds — social development + forensic accounting — building a trusted academic support platform for students worldwide.</p>

      <div className="grid md:grid-cols-2 gap-8 mt-10">
        <article className="border rounded-2xl overflow-hidden bg-white">
          <div className="bg-navy text-white p-6">
            <div className="w-20 h-20 rounded-full bg-amber flex items-center justify-center text-3xl font-bold text-navy">PS</div>
            <h2 className="text-2xl font-bold mt-3">{FOUNDERS.pardon.name}</h2>
            <p className="text-amber text-sm font-semibold">{FOUNDERS.pardon.role}</p>
            <p className="text-white/70 text-sm mt-1">{FOUNDERS.pardon.location}</p>
          </div>
          <div className="p-6 space-y-4 text-sm">
            <section><h3 className="font-bold flex items-center gap-2"><GraduationCap className="w-4 h-4 text-teal" /> Education</h3><p className="text-slate-600 mt-1">{FOUNDERS.pardon.education}</p></section>
            <section><h3 className="font-bold flex items-center gap-2"><Briefcase className="w-4 h-4 text-teal" /> Experience</h3><ul className="list-disc ml-5 text-slate-600 mt-1 space-y-1">{FOUNDERS.pardon.experience.map(e => <li key={e}>{e}</li>)}</ul></section>
            <section><h3 className="font-bold flex items-center gap-2"><Award className="w-4 h-4 text-teal" /> Expertise</h3><div className="flex flex-wrap gap-1.5 mt-2">{FOUNDERS.pardon.expertise.map(x => <span key={x} className="bg-teal-light text-teal-dark text-xs px-2 py-1 rounded-full">{x}</span>)}</div></section>
            <p className="text-xs text-slate-500 bg-grey-light p-3 rounded">{FOUNDERS.pardon.reported_figures}</p>
            <p className="text-xs text-slate-500">{FOUNDERS.pardon.grant_note}</p>
            <div>
              <p className="font-bold text-xs uppercase tracking-wide text-slate-500">Portfolio & Socials</p>
              <div className="flex flex-wrap gap-2 mt-2">
                <a href={pardonPortfolio} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 bg-navy text-white px-3 py-2 rounded-full text-xs font-bold"><Globe className="w-3 h-3" /> Portfolio: pardon2010.vercel.app</a>
                <a href={FOUNDERS.pardon.linkedin} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 bg-[#0A66C2] text-white px-3 py-2 rounded-full text-xs font-bold"><Linkedin className="w-3 h-3" /> LinkedIn</a>
                <a href={FOUNDERS.pardon.facebook} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 bg-[#1877F2] text-white px-3 py-2 rounded-full text-xs font-bold"><Facebook className="w-3 h-3" /> Facebook</a>
                <a href={`mailto:${FOUNDERS.pardon.email}`} className="flex items-center gap-1 border px-3 py-2 rounded-full text-xs font-bold"><Mail className="w-3 h-3" /> {FOUNDERS.pardon.email}</a>
                <a href={`tel:${FOUNDERS.pardon.phone}`} className="flex items-center gap-1 border px-3 py-2 rounded-full text-xs font-bold"><Phone className="w-3 h-3" /> {FOUNDERS.pardon.phone}</a>
              </div>
            </div>
          </div>
        </article>

        <article className="border rounded-2xl overflow-hidden bg-white">
          <div className="bg-teal text-white p-6">
            <div className="w-20 h-20 rounded-full bg-white flex items-center justify-center text-3xl font-bold text-teal">TM</div>
            <h2 className="text-2xl font-bold mt-3">{FOUNDERS.tatenda.name}</h2>
            <p className="text-white/90 text-sm font-semibold">{FOUNDERS.tatenda.role}</p>
            <p className="text-white/70 text-sm mt-1">{FOUNDERS.tatenda.location}</p>
          </div>
          <div className="p-6 space-y-4 text-sm">
            <section><h3 className="font-bold flex items-center gap-2"><GraduationCap className="w-4 h-4 text-teal" /> Education</h3><p className="text-slate-600 mt-1">{FOUNDERS.tatenda.education}</p><p className="text-xs text-slate-500 mt-1">{FOUNDERS.tatenda.education_history}</p></section>
            <section><h3 className="font-bold flex items-center gap-2"><Briefcase className="w-4 h-4 text-teal" /> Experience</h3><ul className="list-disc ml-5 text-slate-600 mt-1 space-y-1">{FOUNDERS.tatenda.experience.map(e => <li key={e}>{e}</li>)}</ul></section>
            <section><h3 className="font-bold flex items-center gap-2"><Award className="w-4 h-4 text-teal" /> Expertise & Skills</h3><div className="flex flex-wrap gap-1.5 mt-2">{FOUNDERS.tatenda.expertise.map(x => <span key={x} className="bg-teal-light text-teal-dark text-xs px-2 py-1 rounded-full">{x}</span>)}</div></section>
            <p className="text-xs text-slate-500 bg-grey-light p-3 rounded">{FOUNDERS.tatenda.research}</p>
            <p className="text-xs text-slate-500">Languages: {FOUNDERS.tatenda.languages}</p>
            <div>
              <p className="font-bold text-xs uppercase tracking-wide text-slate-500">Portfolio & Socials</p>
              <div className="flex flex-wrap gap-2 mt-2">
                <a href={tatendaPortfolio} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 bg-navy text-white px-3 py-2 rounded-full text-xs font-bold"><Globe className="w-3 h-3" /> Portfolio Website</a>
                <a href={FOUNDERS.tatenda.linkedin} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 bg-[#0A66C2] text-white px-3 py-2 rounded-full text-xs font-bold"><Linkedin className="w-3 h-3" /> LinkedIn</a>
                <a href={FOUNDERS.tatenda.facebook} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 bg-[#1877F2] text-white px-3 py-2 rounded-full text-xs font-bold"><Facebook className="w-3 h-3" /> Facebook</a>
                <a href={FOUNDERS.tatenda.tiktok} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 bg-black text-white px-3 py-2 rounded-full text-xs font-bold"><Music2 className="w-3 h-3" /> TikTok</a>
                <a href={`mailto:${FOUNDERS.tatenda.email}`} className="flex items-center gap-1 border px-3 py-2 rounded-full text-xs font-bold"><Mail className="w-3 h-3" /> {FOUNDERS.tatenda.email}</a>
                <a href={`tel:${FOUNDERS.tatenda.phone}`} className="flex items-center gap-1 border px-3 py-2 rounded-full text-xs font-bold"><Phone className="w-3 h-3" /> {FOUNDERS.tatenda.phone}</a>
              </div>
              <p className="text-[10px] text-amber-700 bg-amber/10 border border-amber rounded p-2 mt-3">⚠️ {FOUNDERS.tatenda.portfolio_note} Academic Support Platform has no affiliation with Tatmaq Data Analytics Academy.</p>
            </div>
          </div>
        </article>
      </div>

      <div className="bg-navy text-white rounded-2xl p-6 mt-10">
        <h2 className="font-bold text-lg">Connect With Us — Official Socials</h2>
        <div className="mt-4"><SocialLinksRow links={socialLinks} /></div>
        <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 bg-[#25D366] text-white px-5 py-3 rounded-full font-bold mt-5"><MessageCircle className="w-5 h-5" /> Chat on WhatsApp</a>
      </div>
    </div>
  );
}
