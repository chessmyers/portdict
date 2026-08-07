import type { Metadata } from "next";
import Link from "next/link";
import { SearchBox } from "@/components/search/search-box";
import { buildSiteTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildSiteTitle("Page not found"),
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 sm:py-12">
      <section className="mx-auto max-w-2xl rounded-lg border border-stone-300 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Entry not found
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-stone-950">
          We could not find that dictionary entry.
        </h1>
        <p className="mt-3 leading-7 text-stone-700">
          Check the spelling or search for an English or Portuguese word.
        </p>
        <div className="mt-6">
          <SearchBox />
        </div>
        <Link
          className="mt-6 inline-block text-sm font-semibold text-emerald-800 hover:text-emerald-950"
          href="/"
        >
          Return to the dictionary
        </Link>
      </section>
    </main>
  );
}
