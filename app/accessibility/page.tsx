export const metadata = { title: "Accessibility — WCAG 2.2 AA" };
export default function AccessibilityPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">Accessibility</h1>
      <p className="text-slate-600 mt-3">We target <b>WCAG 2.2 AA</b>: semantic markup, keyboard navigation, visible focus, accessible labels/errors, contrast, captions/transcripts, reduced-motion support. Mobile-first, touch-friendly, low-bandwidth.</p>
      <ul className="list-disc ml-6 mt-4 space-y-2 text-slate-700 text-sm">
        <li>Skip link, landmarks, heading hierarchy</li>
        <li>Large touch targets (44px+), readable type</li>
        <li>Form labels, error messages, focus management</li>
        <li>Colour contrast ≥ 4.5:1, not colour-alone</li>
        <li>Reduced motion & screen-reader support</li>
        <li>Languages: English, Shona, Kiswahili, Chinese [CONFIRM]</li>
      </ul>
      <p className="text-sm mt-6">Found an accessibility barrier? WhatsApp us or use the contact form — we will fix it.</p>
    </div>
  );
}
