export const metadata = { title: "AI Assistant (Disabled)" };
export default function AIPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">AI Assistant</h1>
      <div className="bg-amber/10 border border-amber rounded-xl p-6 mt-6">
        <p className="font-bold">⏸️ AI is currently DISABLED</p>
        <p className="text-sm mt-2">AI scope is unconfirmed. If approved (Phase 5), it will be limited to: explaining services, navigating the platform, general study-skills questions, and general learning guidance. It will identify itself as AI, refuse to write assessed submissions/fabricate citations/give detector-evasion advice, never expose other users' data, and have rate limits + admin disable control.</p>
        <p className="text-sm mt-2">Provider, retention, processing region, cost limits, and escalation rules must be confirmed first. No personal data/files will be sent to an AI provider without disclosure & consent.</p>
      </div>
      <a href="/contact" className="inline-block mt-6 bg-navy text-white px-5 py-2.5 rounded font-semibold">Talk to a Human Instead →</a>
    </div>
  );
}
