"use client";

import Link from "next/link";

export default function ErrorPage({
  reset,
}: Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>) {
  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 sm:py-12">
      <section className="mx-auto max-w-2xl rounded-lg border border-stone-300 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Something went wrong
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-stone-950">
          This page is temporarily unavailable.
        </h1>
        <p className="mt-3 leading-7 text-stone-700">
          Try again, or return to the dictionary and start a new search.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            className="rounded-md bg-emerald-700 px-4 py-2.5 font-semibold text-white transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:ring-offset-2"
            onClick={reset}
            type="button"
          >
            Try again
          </button>
          <Link
            className="rounded-md border border-stone-300 bg-white px-4 py-2.5 font-semibold text-stone-800 transition hover:border-emerald-700 hover:text-emerald-900"
            href="/"
          >
            Return home
          </Link>
        </div>
      </section>
    </main>
  );
}
