import Link from "next/link";
import { SearchBox } from "@/components/search/search-box";

export default function SearchLoading() {
  return (
    <main className="min-h-screen px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-4xl">
        <header className="border-b border-stone-300 pb-6">
          <Link
            href="/"
            className="text-sm font-semibold text-emerald-800 hover:text-emerald-950"
          >
            English-Portuguese Dictionary
          </Link>
          <div className="mt-5">
            <SearchBox />
          </div>
        </header>
        <section className="mt-8 rounded-lg border border-stone-300 bg-white p-5 shadow-sm sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
            Searching
          </p>
          <h1 className="mt-3 text-2xl font-semibold text-stone-950 sm:text-3xl">
            Loading dictionary results...
          </h1>
          <div className="mt-6 grid gap-3" aria-hidden="true">
            <div className="h-4 w-2/3 rounded bg-stone-200" />
            <div className="h-4 w-1/2 rounded bg-stone-200" />
            <div className="h-4 w-5/6 rounded bg-stone-200" />
          </div>
        </section>
      </div>
    </main>
  );
}
