import Image from "next/image";

import { SearchBox } from "@/components/search/search-box";
import { Skeleton } from "@/components/ui/skeleton";

const pageWidthClasses = {
  narrow: "max-w-4xl",
  wide: "max-w-5xl",
} as const;

type DictionaryLoadingProps = {
  label: string;
  title: string;
  width: keyof typeof pageWidthClasses;
};

const DictionaryLoading = ({ label, title, width }: DictionaryLoadingProps) => (
  <main className="min-h-screen px-4 py-5 sm:px-6 sm:py-8">
    <div className={`mx-auto ${pageWidthClasses[width]}`}>
      <header>
        <SearchBox />
      </header>
      <section
        aria-busy="true"
        className="mt-8 min-h-[34rem] rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8 lg:p-10"
        role="status"
      >
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          {label}
        </p>
        <h1 className="mt-1 font-serif text-3xl leading-tight text-card-foreground sm:text-4xl">
          {title}
        </h1>

        <div className="mt-8 flex flex-col items-center sm:mt-10">
          <Image
            alt=""
            aria-hidden="true"
            className="h-auto w-48 sm:w-64"
            height={342}
            priority
            src="/images/booksearchsmall.webp"
            width={512}
          />
          <p className="mt-4 text-center text-base text-muted-foreground sm:text-lg">
            Looking up your word. This will just take a moment.
          </p>
        </div>

        <div
          className="mt-10 grid max-w-xl gap-4 sm:mt-12 sm:gap-5"
          aria-hidden="true"
        >
          <div className="flex items-center gap-4">
            <Skeleton className="size-8 shrink-0 rounded-full sm:size-10" />
            <Skeleton className="h-4 w-4/5" />
          </div>
          <div className="flex items-center gap-4">
            <Skeleton className="size-8 shrink-0 rounded-full sm:size-10" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="flex items-center gap-4">
            <Skeleton className="size-8 shrink-0 rounded-full sm:size-10" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </section>
    </div>
  </main>
);

export default DictionaryLoading;
