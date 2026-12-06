import Link from "next/link";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="mx-auto max-w-lg px-6 py-20 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/icon-192.png"
        alt="ASP App"
        width={72}
        height={72}
        className="w-18 h-18 rounded-2xl mx-auto mb-5 shadow"
      />
      <h1 className="text-2xl font-bold text-navy">You appear to be offline</h1>
      <p className="text-slate-600 text-sm mt-3 leading-relaxed">
        The Academic Support Platform app requires an internet connection to load live orders,
        upload/download private documents, and sync notifications. Reconnect and try again.
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <Link
          href="/"
          className="bg-teal text-white px-5 py-2.5 rounded-full text-sm font-semibold"
        >
          Try again
        </Link>
        <Link
          href="/dashboard"
          className="border border-slate-300 text-navy px-5 py-2.5 rounded-full text-sm font-semibold"
        >
          Student Portal
        </Link>
      </div>
    </div>
  );
}
