import Link from "next/link";
export const metadata = { title: "Academic Integrity Policy" };
export default function Page() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">Academic Integrity Policy</h1>
      <div className="prose mt-6 space-y-4 text-slate-700">
<p><b>Version:</b> v0.1 [PLACEHOLDER — OWNER TO CONFIRM] — Final wording requires owner + legal approval before launch.</p>
<p><b>What we do:</b> Tutoring, coaching, research/methodology guidance, statistics instruction, proofreading within institutional rules, citation guidance, study skills.</p>
<p><b>What we never do:</b> Ghostwriting, contract cheating, impersonation, fabricated data/citations, completing assessed work for submission as your own, or evasion of integrity/detection systems.</p>
<p><b>Your responsibilities:</b> You are the author of your work. Check your institution's policies. Acknowledge this policy at onboarding and on every order — your acknowledgement (with version) is recorded.</p>
<p><b>Flagged requests:</b> Potentially prohibited requests are paused for trained human review. Allowed alternatives will be offered where possible. We never promise grades, publication, or detector outcomes.</p>
<p><b>Similarity checking:</b> Disabled until licensing, privacy, and legal review are complete. Similarity scores do not determine plagiarism.</p>
</div>
      <Link href="/" className="inline-block mt-8 bg-navy text-white px-5 py-2.5 rounded font-semibold">← Back Home</Link>
    </div>
  );
}
