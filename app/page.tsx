import { SearchBox } from "@/components/search-box";

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <section className="w-full max-w-2xl text-center">
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">
          English-Portuguese Dictionary
        </p>
        <h1 className="text-4xl font-semibold text-stone-950 sm:text-5xl">
          Find the word behind the form.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-stone-700 sm:text-lg">
          Search English or Portuguese terms and prepare for lemma-aware results,
          definitions, translations, examples, and conjugations.
        </p>
        <div className="mt-9">
          <SearchBox />
        </div>
      </section>
    </main>
  );
}
