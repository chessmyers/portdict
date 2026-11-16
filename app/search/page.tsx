import type { Metadata } from "next";
import Link from "next/link";
import ContractionBreakdown from "@/components/dictionary/contraction-breakdown";
import { redirect } from "next/navigation";
import GenderPill from "@/components/dictionary/gender-pill";
import LanguagePill from "@/components/dictionary/language-pill";
import PartOfSpeechPill from "@/components/dictionary/part-of-speech-pill";
import { SearchBox } from "@/components/search/search-box";
import SearchNoExactMatchFound, {
  SearchTips,
} from "@/components/search/search-no-exact-match-found";
import { buildLemmaHref } from "@/lib/routes";
import { resolveSearch, validateSearchQuery } from "@/lib/search";
import type { SearchMatch } from "@/lib/search";
import {
  formatPartOfSpeech,
  formatLanguage,
} from "@/lib/dictionary/formatters";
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
              <MatchCard key={matchKey(match)} match={match} query={query} />
            ))}
          </div>
        </section>
      </SearchPageShell>
    );
  }

  return (
    <SearchPageShell query={query}>
      <SearchNoExactMatchFound query={query} suggestions={result.suggestions} />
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

function MatchCard({
  match,
  query,
}: Readonly<{
  match: SearchMatch;
  query: string;
}>) {
  const href = buildLemmaHref(match.lemma, {
    form: match.matchKind === "lemma" ? undefined : query,
  });
  const isInflectedMatch = match.matchKind !== "lemma";

  return (
    <Link
      href={href}
      className="block min-w-0 rounded-lg border border-border bg-card p-4 shadow-sm transition hover:border-primary hover:shadow-md sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
            Matched term
          </p>
          <h2 className="mt-1 wrap-break-word text-xl font-semibold text-card-foreground sm:text-2xl">
            {match.matchedText}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <LanguagePill language={match.lemma.language} />
          <PartOfSpeechPill partOfSpeech={match.lemma.partOfSpeech} />
          {match.lemma.gender && <GenderPill gender={match.lemma.gender} />}
        </div>
      </div>
      <dl className="mt-4 grid min-w-0 gap-3 text-sm sm:grid-cols-3">
        <div className="min-w-0">
          <dt className="font-semibold text-card-foreground">Root lemma</dt>
          <dd className="mt-1 wrap-break-word text-muted-foreground">
            {match.lemma.text}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="font-semibold text-card-foreground">Language</dt>
          <dd className="mt-1 wrap-break-word text-muted-foreground">
            {formatLanguage(match.lemma.language)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="font-semibold text-card-foreground">Part of speech</dt>
          <dd className="mt-1 wrap-break-word text-muted-foreground">
            {formatPartOfSpeech(match.lemma.partOfSpeech)}
          </dd>
        </div>
      </dl>
      <div className="mt-4 grid min-w-0 gap-2 text-sm leading-6 text-muted-foreground">
        <p className="wrap-break-word">
          <span className="font-semibold text-card-foreground">
            Short definition:{" "}
          </span>
          {match.lemma.shortDefinition ?? describeMatch(match)}
        </p>
        {isInflectedMatch ? (
          <p className="wrap-break-word">
            <span className="font-semibold text-card-foreground">
              Inflected form:{" "}
            </span>
            {describeInflectedMatch(match)}
          </p>
        ) : null}
      </div>
      {match.lemma.partOfSpeech === "CONTRACTION" ? (
        <div className="mt-4">
          <ContractionBreakdown parts={match.lemma.contractionParts} result={match.lemma.text} />
        </div>
      ) : null}
      {match.description && !isInflectedMatch ? (
        <p className="mt-3 wrap-break-word text-sm leading-6 text-muted-foreground">
          {match.description}
        </p>
      ) : null}
      <p className="mt-4 text-sm font-semibold text-primary">Open entry</p>
    </Link>
  );
}

function matchKey(match: SearchMatch) {
  return `${match.matchKind}:${match.lemma.id}:${match.normalizedMatchedText}`;
}

function describeMatch(match: SearchMatch) {
  if (match.matchKind === "lemma") {
    return "Exact lemma match.";
  }

  if (match.matchKind === "conjugation") {
    return `Conjugated form of ${match.lemma.text}.`;
  }

  return `Search alias for ${match.lemma.text}.`;
}

function describeInflectedMatch(match: SearchMatch) {
  if (match.morphology) {
    const grammar = formatMorphology(match.morphology);
    const description = match.description
      ? ` (${trimSentence(match.description)})`
      : "";

    return `${grammar} of ${match.lemma.text}${description}.`;
  }

  return match.description ?? `Form of ${match.lemma.text}.`;
}

function formatMorphology(morphology: NonNullable<SearchMatch["morphology"]>) {
  return [
    formatPerson(morphology.person),
    morphology.number,
    morphology.tense,
    morphology.mood,
  ]
    .filter(Boolean)
    .join(" ");
}

function formatPerson(person: string | null) {
  if (!person) {
    return null;
  }

  if (["first", "second", "third"].includes(person)) {
    return `${person}-person`;
  }

  return person;
}

function trimSentence(value: string) {
  return value.trim().replace(/\.$/, "");
}
