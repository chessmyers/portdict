import { SearchBox } from "@/components/search/search-box";

const pageWidthClasses = {
  narrow: "max-w-4xl",
  wide: "max-w-5xl",
} as const;

type DictionaryLoadingProps = {
  label: string;
  title: string;
  width: keyof typeof pageWidthClasses;
};

const DictionaryLoading = ({
  label,
  title,
  width,
}: DictionaryLoadingProps) => (
  <main className="min-h-screen px-4 py-5 sm:px-6 sm:py-8">
    <div className={`mx-auto ${pageWidthClasses[width]}`}>
      <header className="border-b border-border pb-6">
        <SearchBox />
      </header>
      <section
        aria-busy="true"
        className="mt-8 rounded-xl border border-border bg-card p-6 sm:p-8"
        role="status"
      >
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          {label}
        </p>
        <h1 className="mt-1 font-serif text-3xl leading-tight text-card-foreground sm:text-4xl">
          {title}
        </h1>
        <div className="mt-6 grid gap-3" aria-hidden="true">
          <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
        </div>
      </section>
    </div>
  </main>
);

export default DictionaryLoading;
