import { SearchBox } from "@/components/search/search-box";
import { Badge } from "@/components/ui/badge";
import { Search, Sparkles } from "lucide-react";
import Link from "next/link";

export default function Home() {
  return (
    <main className="relative flex flex-1 items-center px-4 py-6 sm:px-6 sm:py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[url('/images/homepagebackground.webp')] bg-cover bg-center bg-no-repeat opacity-20"
      />

      <section className="relative mx-auto w-full max-w-7xl -translate-y-12 sm:-translate-y-14">
        <div className="text-center">
          <Badge
            variant="secondary"
            className="gap-2 bg-card px-4 py-2 text-sm text-primary shadow-sm [&>svg]:size-4!"
          >
            <Sparkles aria-hidden="true" className="size-4" strokeWidth={2} />
            <span>Your bridge between English and Portuguese</span>
          </Badge>
          <h1 className="mx-auto mt-6 font-serif text-4xl leading-[1.05] text-foreground sm:text-5xl lg:whitespace-nowrap lg:text-[clamp(3rem,4vw,3.75rem)]">
            Search words, forms, and{" "}
            <span className="text-primary">translations.</span>
          </h1>
        </div>

        <p className="mx-auto mt-5 max-w-4xl text-center text-base leading-7 text-muted-foreground lg:whitespace-nowrap">
          Enter an English or Portuguese word. Inflected Portuguese forms
          resolve to their root lemma.
        </p>

        <div className="mx-auto w-full max-w-3xl">
          <div id="dictionary-search" className="mt-7 scroll-mt-24">
            <SearchBox />
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
            <span className="mr-1 text-muted-foreground">Try</span>
            {[
              { label: "bebo", href: "/search?q=bebo" },
              { label: "casas", href: "/search?q=casas" },
              { label: "como", href: "/search?q=como" },
              { label: "drink", href: "/search?q=drink" },
            ].map((example) => (
              <Link
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 font-semibold text-primary shadow-sm transition-[border-color,background-color,box-shadow] hover:border-primary/50 hover:bg-primary/5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                href={example.href}
                key={example.href}
              >
                <Search aria-hidden="true" className="size-4" strokeWidth={2} />
                {example.label}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
