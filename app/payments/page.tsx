import { PAYMENT_METHODS, WHATSAPP_LINK } from "@/lib/constants";
import { MessageCircle, ShieldCheck, CreditCard, Copy } from "lucide-react";
export const metadata = { title: "Payments — EcoCash, InnBucks, POSB, OneMoney" };
export default function PaymentsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy flex items-center gap-3"><CreditCard className="w-8 h-8 text-teal" /> Payment Options</h1>
      <p className="text-slate-600 mt-3">Pay in <b>USD, ZiG, EUR, GBP</b>. Use any method below — then submit your transaction reference in your dashboard for finance verification. Card & PayPal disabled until verified.</p>
      <div className="grid md:grid-cols-2 gap-6 mt-8">
        {PAYMENT_METHODS.map(p => (
          <div key={p.id} className="border rounded-xl p-6 bg-white">
            <div className="flex justify-between items-start"><div><h2 className="font-bold text-lg text-navy">{p.name}</h2><p className="text-sm text-slate-600">{p.desc}</p></div><span className="text-xs bg-teal-light px-2 py-1 rounded-full">{p.currency}</span></div>
            {p.account && p.account !== "—" && (
              <div className="bg-grey-light rounded-lg p-3 mt-4 flex justify-between items-center">
                <div><p className="text-xs text-slate-500">Account / Number</p><p className="font-mono font-bold text-navy">{p.account}</p></div>
                <span className="text-xs bg-white border px-2 py-1 rounded-full flex items-center gap-1"><Copy className="w-3 h-3" /> Copy</span>
              </div>
            )}
            <p className="text-xs text-amber-700 bg-amber/10 border border-amber rounded p-2 mt-3">{p.status}</p>
            <p className="text-xs text-slate-500 mt-3">Invoice → Pay → Submit reference → Finance verifies → Receipt. Never share PINs/passwords/OTPs.</p>
          </div>
        ))}
      </div>
      <div className="bg-teal-light rounded-xl p-6 mt-8 flex flex-col md:flex-row gap-4 items-start">
        <ShieldCheck className="w-8 h-8 text-teal shrink-0" />
        <div><h2 className="font-bold text-navy">Secure & Transparent</h2><p className="text-sm text-slate-700 mt-1">Every payment links to a numbered invoice & receipt in our double-entry ledger. Deposits/balances & refund rules [PLACEHOLDER — OWNER TO CONFIRM] shown on your quote before you pay.</p>
        <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 bg-[#25D366] text-white px-4 py-2 rounded-full font-bold text-sm mt-3"><MessageCircle className="w-4 h-4" /> Ask on WhatsApp</a></div>
      </div>
      <p className="text-xs text-slate-400 mt-6">⚠️ Confirm these are official business accounts for the legal entity before paying. Payment providers & business accounts: [CONFIRM].</p>
    </div>
  );
}
