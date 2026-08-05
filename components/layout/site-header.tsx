import Link from "next/link";

const SiteHeader = () => (
  <header className="border-b border-border bg-card">
    <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
      <Link
        href="/"
        aria-label="English-Portuguese Dictionary home"
        className="group flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
      >
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold tracking-wide text-primary-foreground transition-colors group-hover:bg-emerald-800"
        >
          PT
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            English-Portuguese
          </span>
          <span className="block font-serif text-lg font-semibold text-card-foreground">
            Dictionary
          </span>
        </span>
      </Link>

      <nav aria-label="Primary navigation">
        <Link
          href="/#dictionary-search"
          className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-secondary-foreground transition-colors hover:bg-secondary hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Search
        </Link>
      </nav>
    </div>
  </header>
);

export default SiteHeader;
