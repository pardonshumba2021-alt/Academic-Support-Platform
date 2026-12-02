import AIChatbot from "@/components/AIChatbot";
import { WHATSAPP_LINK } from "@/lib/constants";
export const metadata = { title: "AI Assistant — Welcome, Services, Pricing & Payments" };
export default function AIPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">AI Assistant 🤖</h1>
      <p className="text-slate-600 mt-3">Our inbuilt AI chatbot welcomes you, explains services, pricing, payment options (EcoCash, InnBucks, bank transfer), global accessibility, and gives quick contact guidance.</p>
      <div className="bg-teal-light border border-teal rounded-xl p-6 mt-6">
        <p className="font-bold text-navy">👉 Tap the navy chat button (bottom right) to start chatting!</p>
        <p className="text-sm text-slate-700 mt-2">It identifies itself as AI, explains limitations, refuses to write assessed work/fabricate citations/give detector-evasion advice, never exposes other users' data, and escalates to a human via WhatsApp.</p>
        <p className="text-xs text-slate-500 mt-2">Rule-based assistant — no personal data sent to external AI providers. Admin can disable anytime in Settings.</p>
      </div>
      <div className="grid md:grid-cols-2 gap-4 mt-6">
        <div className="border rounded-xl p-5"><h2 className="font-bold">What it can do</h2><ul className="list-disc ml-5 text-sm text-slate-600 mt-2 space-y-1"><li>Explain services & how to start</li><li>Explain pricing (placeholder) & currencies</li><li>Explain EcoCash/InnBucks/bank payments</li><li>Guide you to WhatsApp/contact</li><li>Explain founders & global access</li></ul></div>
        <div className="border rounded-xl p-5"><h2 className="font-bold">What it will never do</h2><ul className="list-disc ml-5 text-sm text-slate-600 mt-2 space-y-1"><li>Write assessed submissions</li><li>Fabricate citations/data</li><li>Give detector-evasion advice</li><li>Make academic decisions</li><li>Expose private data</li></ul></div>
      </div>
      <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="inline-block mt-6 bg-[#25D366] text-white px-5 py-3 rounded-full font-bold">💬 Prefer a human? WhatsApp Us</a>
    </div>
  );
}
