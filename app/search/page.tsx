import type { Metadata } from "next";
import { redirect } from "next/navigation";
import MatchCard from "@/components/search/match-card";
import { SearchBox } from "@/components/search/search-box";
import SearchNoExactMatchFound, {
  SearchTips,
} from "@/components/search/search-no-exact-match-found";
import { buildLemmaHref } from "@/lib/routes";
import { resolveSearch, validateSearchQuery } from "@/lib/search";
import type { SearchMatch } from "@/lib/search";
import {
  loadMatchCardForms,
  type MatchCardForms,
} from "@/lib/search/match-card-forms";
import { findMatchCardFormAliases } from "@/lib/search/prisma-source";
import { getSingleParam } from "@/lib/http/search-params";
import { buildSiteTitle } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: buildSiteTitle("Search"),
  description:
    "Search English and Portuguese dictionary entries, inflected forms, and translations.",
  alternates: {
    canonical: "/search",
  },
  robots: {
    index: false,
    follow: true,
  },
};

type SearchPageProps = {
  searchParams: Promise<{
    q?: string | string[];
  }>;
};

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const { q } = await searchParams;
  const validation = validateSearchQuery(getSingleParam(q));

  if (!validation.ok) {
    const isEmpty = validation.code === "empty";

    return (
      <SearchPageShell query="">
        <section className="rounded-lg border border-border bg-card p-5 shadow-sm sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            {isEmpty ? "Empty search" : "Search not accepted"}
          </p>
          <h1 className="mt-3 text-2xl font-semibold text-card-foreground sm:text-3xl">
            {validation.message}
          </h1>
          <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">
            {isEmpty
              ? "Try an English or Portuguese lemma, plural, or conjugated form."
              : "Short, plain-text words and phrases work best."}
          </p>
          <SearchTips />
        </section>
      </SearchPageShell>
    );
  }

  const { query } = validation;
  let result;

  try {
    result = await resolveSearch(query);
  } catch (error) {
    console.error("Search failed.", error);

    return (
      <SearchPageShell query={query}>
        <section className="rounded-lg border border-border bg-card p-5 shadow-sm sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-destructive">
            Search unavailable
          </p>
          <h1 className="mt-3 text-2xl font-semibold text-card-foreground sm:text-3xl">
            We could not complete this search.
          </h1>
          <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">
            Please try again in a moment.
          </p>
        </section>
      </SearchPageShell>
    );
  }

  if (result.kind === "direct") {
    redirect(buildLemmaHref(result.match.lemma));
  }

  if (result.kind === "inflected") {
    redirect(buildLemmaHref(result.redirectTo, { form: query }));
  }

  let forms = new Map<string, MatchCardForms>();

  try {
    forms = await loadMatchCardForms(
      result.kind === "ambiguous" ? result.matches : result.suggestions,
      findMatchCardFormAliases,
    );
  } catch (error) {
    console.error("Search entry forms could not be loaded.", error);
  }

  if (result.kind === "ambiguous") {
    return (
      <SearchPageShell query={query}>
        <section className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            Multiple matches
          </p>
          <h1 className="mt-3 wrap-break-word text-2xl font-semibold text-foreground sm:text-3xl">
            Choose the meaning for &ldquo;{query}&rdquo;.
          </h1>
          <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">
            This spelling can point to more than one entry. Open the closest
            match to see definitions, examples, translations, and conjugations.
          </p>
          <div className="mt-6 grid gap-3">
            {result.matches.map((match) => (
              <MatchCard
                key={matchKey(match)}
                match={match}
                query={query}
                forms={forms.get(match.lemma.id)}
              />
            ))}
          </div>
        </section>
      </SearchPageShell>
    );
  }

  return (
    <SearchPageShell query={query}>
      <SearchNoExactMatchFound
        query={query}
        suggestions={result.suggestions}
        forms={forms}
      />
    </SearchPageShell>
  );
}

function SearchPageShell({
  children,
  query,
}: Readonly<{
  children: React.ReactNode;
  query: string;
}>) {
  return (
    <main className="min-h-screen px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-4xl">
        <header>
          <SearchBox defaultQuery={query} />
        </header>
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}

function matchKey(match: SearchMatch) {
  return `${match.matchKind}:${match.lemma.id}:${match.normalizedMatchedText}`;
}
