import { SearchBox } from "@/components/search/search-box";

export default function LookupLoading() {
  return (
    <main className="min-h-screen px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <header>
          <SearchBox />
        </header>

        <div
          aria-busy="true"
          className="mx-auto mt-8 flex max-w-2xl items-center gap-4 rounded-2xl border border-border bg-card px-5 py-6 sm:px-6"
          role="status"
        >
          <span
            aria-hidden="true"
            className="size-6 shrink-0 rounded-full border-2 border-primary/25 border-t-primary motion-safe:animate-spin"
          />
          <p className="min-w-0 text-lg text-card-foreground sm:text-xl">
            Looking up your word…
          </p>
        </div>
      </div>
    </main>
  );
}
