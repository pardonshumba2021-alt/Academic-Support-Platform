import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-24 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-teal">404</p>
      <h1 className="text-3xl font-bold text-navy mt-3">Page not found</h1>
      <p className="text-slate-600 mt-4">
        The page you requested could not be found or is no longer published.
      </p>
      <div className="flex flex-wrap justify-center gap-3 mt-8">
        <Link href="/" className="bg-navy text-white px-5 py-2.5 rounded font-semibold text-sm">
          Return home
        </Link>
        <Link
          href="/services"
          className="border border-navy text-navy px-5 py-2.5 rounded font-semibold text-sm"
        >
          Browse services
        </Link>
      </div>
    </div>
  );
}
