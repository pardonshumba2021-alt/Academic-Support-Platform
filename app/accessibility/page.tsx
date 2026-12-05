import Link from "next/link";

export const metadata = { title: "Accessibility — WCAG 2.2 AA" };

export default function AccessibilityPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">Accessibility</h1>
      <p className="text-slate-600 mt-3">
        We target <b>WCAG 2.2 AA</b>: semantic markup, keyboard navigation, visible focus,
        accessible labels/errors, contrast, captions/transcripts, and reduced-motion support.
        Mobile-first, touch-friendly, and designed for low-bandwidth connections.
      </p>
      <ul className="list-disc ml-6 mt-4 space-y-2 text-slate-700 text-sm">
        <li>Skip link, landmarks, and heading hierarchy</li>
        <li>Large touch targets (44px+) and readable typography</li>
        <li>Form labels, error messages, and focus management</li>
        <li>Colour contrast ≥ 4.5:1, not colour-alone</li>
        <li>Reduced motion and screen-reader support</li>
        <li>Primary platform language: English (contact us to request language support)</li>
      </ul>
      <p className="text-sm mt-6">
        Found an accessibility barrier?{" "}
        <Link href="/contact" className="text-teal underline">
          Contact us
        </Link>{" "}
        or reach out on WhatsApp so we can address it.
      </p>
    </div>
  );
}
