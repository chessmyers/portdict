import type { Metadata } from "next";
import Link from "next/link";
import { SearchBox } from "@/components/search/search-box";
import SearchTermButton from "@/components/search/search-term-button";
import { Pill } from "@/components/ui/pill";
import { buildLemmaHref } from "@/lib/routes";
import { Sparkles } from "lucide-react";

const HOME_TITLE = "Portuguese–English Dictionary";
const TRY_IT_TERMS = ["bebo", "casas", "como", "bread"] as const;
const SAMPLE_ENTRIES = [
  { text: "casa", gloss: "house", language: "PT", slug: "casa-noun" },
  { text: "beber", gloss: "to drink", language: "PT", slug: "beber-verb" },
] as const;

export const metadata: Metadata = {
  title: `${HOME_TITLE} | PortDict`,
  description:
    "Look up words in English or Portuguese. Find translations, sentence examples, verb conjugations, and Brazilian and European Portuguese audio.",
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <main
      data-page="home"
      className="relative flex flex-1 items-start px-4 py-6 sm:items-center sm:px-6 sm:py-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[url('/images/newhomepagebackground-4.webp')] bg-cover bg-center bg-no-repeat opacity-20"
      />

      <section className="relative mx-auto w-full max-w-7xl sm:-translate-y-14">
        <div className="text-center">
          <Pill
            icon={
              <Sparkles aria-hidden="true" className="size-4" strokeWidth={2} />
            }
            text="Your bridge between Portuguese and English"
          />
          <h1 className="mx-auto mt-6 font-serif text-4xl leading-[1.05] text-foreground sm:text-5xl lg:whitespace-nowrap lg:text-[clamp(3rem,4vw,3.75rem)]">
            Portuguese–English <span className="text-primary">Dictionary</span>
          </h1>
        </div>

        <p className="mx-auto mt-5 max-w-3xl text-center text-base leading-7 text-muted-foreground">
          Look up words in either language, find the verb behind forms like{" "}
          <span lang="pt">bebo</span>, and hear Brazilian and European Portuguese pronunciation.
        </p>

        <div className="mx-auto w-full max-w-3xl">
          <div id="dictionary-search" className="mt-7 scroll-mt-24">
            <SearchBox />
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
            <span className="mr-1 text-muted-foreground">Try</span>
            {TRY_IT_TERMS.map((term) => (
              <SearchTermButton key={term} term={term} />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <span>Browse entries</span>
            {SAMPLE_ENTRIES.map((entry) => (
              <Link
                key={entry.slug}
                href={buildLemmaHref(entry)}
                prefetch={false}
                className="rounded-sm text-primary underline underline-offset-4 hover:no-underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span lang="pt">{entry.text}</span> ({entry.gloss})
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
