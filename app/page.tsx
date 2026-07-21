import { SearchBox } from "@/components/search-box";
import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 sm:py-10">
      <section className="mx-auto w-full max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          English-Portuguese Dictionary
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-stone-950 sm:text-4xl">
          Search words, forms, and translations.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-stone-700">
          Enter an English or Portuguese word. Inflected Portuguese forms resolve
          to their root lemma when the dictionary can identify them.
        </p>
        <div className="mt-7">
          <SearchBox />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-stone-600">Try</span>
          {[
            { label: "bebo", href: "/search?q=bebo" },
            { label: "casas", href: "/search?q=casas" },
            { label: "como", href: "/search?q=como" },
            { label: "drink", href: "/search?q=drink" },
          ].map((example) => (
            <Link
              className="rounded-md border border-stone-300 bg-white px-3 py-1.5 font-medium text-stone-800 transition hover:border-emerald-700 hover:text-emerald-900"
              href={example.href}
              key={example.href}
            >
              {example.label}
            </Link>
          ))}
        </div>

        <div className="mt-10 border-t border-stone-300 pt-6">
          <h2 className="text-base font-semibold text-stone-950">
            Dictionary entries include
          </h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-sm font-semibold text-stone-950">Lemmas</dt>
              <dd className="mt-1 text-sm leading-6 text-stone-700">
                Root forms for plurals, conjugations, and aliases.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-stone-950">
                Examples
              </dt>
              <dd className="mt-1 text-sm leading-6 text-stone-700">
                Portuguese sentences with English translations.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-stone-950">
                Verb tables
              </dt>
              <dd className="mt-1 text-sm leading-6 text-stone-700">
                Conjugations for seeded Portuguese verb entries.
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  );
}
