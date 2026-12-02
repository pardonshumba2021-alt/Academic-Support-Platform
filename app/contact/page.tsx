import { WHATSAPP_LINK, PAYMENT_METHODS } from "@/lib/constants";
import SocialLinksRow from "@/components/SocialLinks";
import { MessageCircle, Phone, Mail, CreditCard } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
export const metadata = { title: "Contact Us — WhatsApp, Email & Socials" };
export default async function ContactPage() {
  const supabase = createClient();
  const { data: settings } = await supabase.from("site_settings").select("*").eq("key", "social_links").single();
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">Contact Us</h1>
      <p className="text-slate-600 mt-2">Fastest way: WhatsApp. Or use the form, email, or socials below. We serve students worldwide.</p>

      <div className="grid md:grid-cols-3 gap-4 mt-8">
        <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="bg-[#25D366] text-white rounded-xl p-5 text-center font-bold"><MessageCircle className="w-8 h-8 mx-auto" /><p className="mt-2">WhatsApp Chat</p><p className="text-xs font-normal opacity-90">Tap to chat & call instantly</p></a>
        <a href="tel:+263787700388" className="border rounded-xl p-5 text-center font-bold text-navy"><Phone className="w-8 h-8 mx-auto text-teal" /><p className="mt-2">Call Us</p><p className="text-xs font-normal text-slate-500">+263 787 700 388 [CONFIRM]</p></a>
        <a href="mailto:hello@academic-support-platform.example" className="border rounded-xl p-5 text-center font-bold text-navy"><Mail className="w-8 h-8 mx-auto text-teal" /><p className="mt-2">Email</p><p className="text-xs font-normal text-slate-500">Registered email [CONFIRM]</p></a>
      </div>

      <div className="grid md:grid-cols-2 gap-8 mt-10">
        <form className="space-y-4 border rounded-xl p-6">
          <h2 className="font-bold text-navy">Send a Message</h2>
          <div><label htmlFor="name" className="font-semibold text-sm">Name</label><input id="name" required className="w-full border rounded px-3 py-2 mt-1" /></div>
          <div><label htmlFor="email" className="font-semibold text-sm">Email</label><input id="email" type="email" required className="w-full border rounded px-3 py-2 mt-1" /></div>
          <div><label htmlFor="subject" className="font-semibold text-sm">Subject</label><input id="subject" className="w-full border rounded px-3 py-2 mt-1" /></div>
          <div><label htmlFor="message" className="font-semibold text-sm">Message</label><textarea id="message" required rows={5} className="w-full border rounded px-3 py-2 mt-1" /></div>
          <p className="text-xs text-slate-500">Spam controls + privacy notice. Data minimisation. [PLACEHOLDER — OWNER TO CONFIRM]</p>
          <button className="bg-teal text-white px-6 py-3 rounded font-bold w-full">Send Message</button>
        </form>
        <div className="space-y-6">
          <section className="border rounded-xl p-6">
            <h2 className="font-bold text-navy">Follow Us — Official Socials</h2>
            <div className="mt-4"><SocialLinksRow links={settings?.value} /></div>
            <p className="text-xs text-slate-500 mt-3">LinkedIn • TikTok • Facebook • GitHub • X • Instagram • YouTube • WhatsApp — also in header & footer.</p>
          </section>
          <section className="border rounded-xl p-6">
            <h2 className="font-bold text-navy flex items-center gap-2"><CreditCard className="w-5 h-5 text-teal" /> Payments</h2>
            <ul className="text-sm text-slate-600 mt-2 space-y-1">{PAYMENT_METHODS.slice(0,4).map(p => <li key={p.id}>• <b>{p.name}</b> — {p.currency} — {p.status}</li>)}</ul>
            <a href="/payments" className="text-teal font-semibold text-sm mt-2 inline-block">Full payment details →</a>
          </section>
        </div>
      </div>
    </div>
  );
}
