"use client";
import Link from "next/link";

export default function GlobalRouteError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-24 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-teal">Notice</p>
      <h1 className="text-3xl font-bold text-navy mt-3">Something went wrong</h1>
      <p className="text-slate-600 mt-4">
        We could not load this page right now. Please try again in a moment.
      </p>
      <div className="flex flex-wrap justify-center gap-3 mt-8">
        <button
          type="button"
          onClick={reset}
          className="bg-teal text-white px-5 py-2.5 rounded font-semibold text-sm"
        >
          Try again
        </button>
        <Link
          href="/"
          className="border border-navy text-navy px-5 py-2.5 rounded font-semibold text-sm"
        >
          Return home
        </Link>
      </div>
    </div>
  );
}
