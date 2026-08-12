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
      <section className="mx-auto max-w-2xl rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-destructive">
          Something went wrong
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-card-foreground">
          This page is temporarily unavailable.
        </h1>
        <p className="mt-3 leading-7 text-muted-foreground">
          Try again, or return to the dictionary and start a new search.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            className="rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground transition hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background"
            onClick={reset}
            type="button"
          >
            Try again
          </button>
          <Link
            className="rounded-md border border-border bg-card px-4 py-2.5 font-semibold text-secondary-foreground transition hover:border-primary hover:text-accent-foreground"
            href="/"
          >
            Return home
          </Link>
        </div>
      </section>
    </main>
  );
}
