"use client";
import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Send, Bot, Phone } from "lucide-react";
import { WHATSAPP_LINK, PAYMENT_METHODS } from "@/lib/constants";

type Msg = { from: "bot" | "user"; text: string };

const KNOWLEDGE: { keys: string[]; reply: string }[] = [
  { keys: ["hello", "hi", "hey", "morning", "afternoon"], reply: "Hello! 👋 Welcome to ACADEMIC SUPPORT PLATFORM. I'm your AI assistant. I can explain our services, pricing, payment options (EcoCash, InnBucks, bank transfer), and help you contact us instantly via WhatsApp. What would you like to know?" },
  { keys: ["service", "what do you do", "offer", "tutor", "help"], reply: "We offer 9 services: 1) Research & Methodology Guidance, 2) Tutoring & Module Coaching, 3) Statistics & Data Analysis, 4) Proofreading & Editing Research Projects, 5) Citation & Referencing Guidance, 6) Study Skills & Academic Writing, 7) O Level & A Level Projects, 8) Research Topic Formulation, 9) Research Proposal Writing Guidance. Prices are editable by founders in Admin — see /services. All support is for student-authored work only — we never write your assignments for you. See /services for details." },
  { keys: ["price", "cost", "how much", "fee", "pricing"], reply: "Prices are [PLACEHOLDER — OWNER TO CONFIRM] and come from approved pricing rules. Simple services may show a price; complex work is quoted after staff review. Currency: USD / ZWL / EUR / GBP. No hidden fees — inclusions, deposit/balance, and quote validity are shown on every quote. Tap 'Start Enquiry' to get your quote." },
  { keys: ["pay", "payment", "ecocash", "innbucks", "bank", "transfer"], reply: "Payment options: EcoCash, InnBucks, OneMoney, and Bank Transfer (local USD/ZWL + international EUR/GBP). Card & PayPal are disabled until verified. How it works: you get an invoice → pay via your chosen method → submit the transaction reference → finance verifies → receipt issued. See /payments for full details." },
  { keys: ["whatsapp", "contact", "call", "phone", "talk", "human"], reply: `You can chat with us instantly on WhatsApp — tap the green WhatsApp button or click here: ${WHATSAPP_LINK}. Or use the Contact form. We serve students worldwide (Zimbabwe, Africa & international) online. Response times [CONFIRM].` },
  { keys: ["founder", "pardon", "tatenda", "who are you", "about"], reply: "Founded by Pardon Shumba (Social Work & Development, Hurungwe, Mashonaland West — University of Zimbabwe BSW Hons 2.1) and Tatenda Makuvaza (Forensic Accounting Hons 2.1, University of Zimbabwe — audit, fraud analytics, data analysis). See /founders for full backgrounds + portfolio links." },
  { keys: ["write", "assignment", "homework", "do my", "ghostwrite", "cheat"], reply: "I understand you need help, but I can't write assessed work for you, fabricate citations/data, or help evade detection — that's against our Academic Integrity Policy. What I CAN do: tutor you, guide your research/methodology, teach statistics, give feedback on your draft, and help with referencing. Would you like to start a tutoring enquiry?" },
  { keys: ["language", "shona", "kiswahili", "chinese", "global", "worldwide", "international"], reply: "We serve students worldwide online. Platform language: English (Shona, Kiswahili & Chinese support [CONFIRM — levels to be confirmed by founders]). Currencies: USD, ZWL, EUR, GBP. Time zones & scheduling are flexible — tell us your location in your enquiry." },
  { keys: ["plagiarism", "similarity", "checker", "turnitin"], reply: "Our plagiarism/similarity checker is currently DISABLED pending licensing & legal review. We offer manual citation guidance instead — see /plagiarism-checker. Similarity scores do not determine plagiarism." },
  { keys: ["testimonial", "review", "student feedback"], reply: "See real student testimonials at /testimonials — published only with consent. Founders can add/edit them in Admin → Testimonials. We never publish fake reviews." },
  { keys: ["login", "founder", "admin", "dashboard"], reply: "Students: Login at /login. Founders/Owners: secure Founder Login at /founder-login — owners have full access to monitor all activities (users, orders, finance, audit logs). If you're a founder, use your registered email + strong password (MFA recommended)." },
];

function getReply(input: string): string {
  const lower = input.toLowerCase();
  for (const item of KNOWLEDGE) if (item.keys.some(k => lower.includes(k))) return item.reply;
  return "Thanks for asking! I can help with: Services, Pricing, Payments (EcoCash/InnBucks/Bank), Founders, or Contact via WhatsApp. For anything specific, tap the WhatsApp button to chat with a human instantly. What would you like to know?";
}

export default function AIChatbot() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([{ from: "bot", text: "Hello! 👋 Welcome to ACADEMIC SUPPORT PLATFORM. I'm your AI assistant — I can explain services, pricing, payments, and help you contact us. How can I help you today?" }]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, open]);

  function send(e: React.FormEvent) {
    e.preventDefault(); if (!input.trim()) return;
    const userText = input; setInput("");
    setMsgs(m => [...m, { from: "user", text: userText }]);
    setTyping(true);
    setTimeout(() => { setMsgs(m => [...m, { from: "bot", text: getReply(userText) }]); setTyping(false); }, 700);
  }

  return (
    <>
      <button onClick={() => setOpen(!open)} aria-label="Open AI assistant" className="fixed bottom-24 right-4 z-50 w-14 h-14 rounded-full bg-navy text-white shadow-xl flex items-center justify-center hover:bg-navy-light">
        {open ? <X className="w-6 h-6" /> : <Bot className="w-7 h-7" />}
      </button>
      {open && (
        <div className="fixed bottom-40 right-4 z-50 w-[92vw] max-w-sm bg-white rounded-2xl shadow-2xl border overflow-hidden flex flex-col" style={{ height: "480px", maxHeight: "70vh" }} role="dialog" aria-label="AI Assistant">
          <div className="bg-navy text-white p-4">
            <p className="font-bold flex items-center gap-2"><Bot className="w-5 h-5 text-amber" /> AI Assistant</p>
            <p className="text-xs text-white/70 mt-1">AI-generated • Limited support • Check with your tutor • No personal data sent to external AI</p>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-grey-light">
            {msgs.map((m, i) => (
              <div key={i} className={`max-w-[85%] p-3 rounded-2xl text-sm ${m.from === "user" ? "ml-auto bg-teal text-white rounded-br-none" : "bg-white border rounded-bl-none"}`}>{m.text}</div>
            ))}
            {typing && <div className="bg-white border p-3 rounded-2xl text-sm w-20">Typing…</div>}
            <div ref={bottomRef} />
          </div>
          <div className="p-2 flex gap-2 border-t">
            <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="bg-[#25D366] text-white px-3 py-2 rounded-full text-xs font-bold flex items-center gap-1"><Phone className="w-3 h-3" />WhatsApp</a>
            <form onSubmit={send} className="flex-1 flex gap-2">
              <label htmlFor="ai-input" className="sr-only">Type your question</label>
              <input id="ai-input" value={input} onChange={e => setInput(e.target.value)} placeholder="Ask about services, pricing, payments…" className="flex-1 border rounded-full px-3 py-2 text-sm outline-none" />
              <button className="bg-navy text-white p-2 rounded-full" aria-label="Send"><Send className="w-4 h-4" /></button>
            </form>
          </div>
          <p className="text-[10px] text-slate-400 px-3 pb-2">I refuse to write assessed work, fabricate citations, or give detector-evasion advice. Escalate to a human via WhatsApp anytime.</p>
        </div>
      )}
    </>
  );
}
