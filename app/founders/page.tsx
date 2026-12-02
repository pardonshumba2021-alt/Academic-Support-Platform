import Link from "next/link";
export const metadata = { title: "Meet the Founders" };
export default function Page() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">Meet the Founders</h1>
      <div className="prose mt-6 space-y-4 text-slate-700">
<p><b>Pardon Shumba</b> — Social Work and Development Practitioner based in Hurungwe District, Mashonaland West, Zimbabwe. University of Zimbabwe, Bachelor of Social Work (Honours), Upper Second-Class (2.1), August 2026. Field Officer, Tererai Trent International Foundation (Aug 2025–present); Student Intern, Department of Social Development, Hurungwe (Aug 2024–Aug 2025). Experience in child protection, social welfare, psychosocial support, humanitarian assistance, community development, project coordination, monitoring & evaluation, and research. Figures reported in his portfolio (14 schools, 20 trainees, 16 wards, 10 workshops, 70 cases) are as reported — not independently audited. The US$45,000 Australian Embassy grant was secured by the project team for Denderedzi Secondary School Science and Technology Centre.</p>
<p><b>Tatenda Makuvaza</b> — Bachelor of Science Honours in Forensic Accounting, University of Zimbabwe, Upper Second Class (2.1), Aug 2022–Jul 2026. Internal Auditor, Mukumba Brothers Pvt Ltd (May–Aug 2026); Industrial Attachment (Sep 2024–Jul 2026). Training in forensic accounting, fraud analytics, financial-crime investigations, audit & assurance, accounting information systems, financial risk management, and research. Skills: Python, SPSS, SQL, STATA, Excel. Research: public transport fraud mitigation.</p>
<p><i>Biographies pending founder review before publication. Contact details are only published after each founder confirms business channels. No Tatmaq Data Analytics Academy affiliation.</i></p>
</div>
      <Link href="/" className="inline-block mt-8 bg-navy text-white px-5 py-2.5 rounded font-semibold">← Back Home</Link>
    </div>
  );
}
