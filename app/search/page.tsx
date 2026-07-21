import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SearchBox } from "@/components/search-box";
import { buildLemmaHref } from "@/lib/routes";
import { resolveSearch, validateSearchQuery } from "@/lib/search";
import type { SearchMatch, SearchSuggestion } from "@/lib/search";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Search - English-Portuguese Dictionary",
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
        <section className="rounded-lg border border-stone-300 bg-white p-5 shadow-sm sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
            {isEmpty ? "Empty search" : "Search not accepted"}
          </p>
          <h1 className="mt-3 text-2xl font-semibold text-stone-950 sm:text-3xl">
            {validation.message}
          </h1>
          <p className="mt-3 max-w-2xl leading-7 text-stone-700">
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
        <section className="rounded-lg border border-stone-300 bg-white p-5 shadow-sm sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
            Search unavailable
          </p>
          <h1 className="mt-3 text-2xl font-semibold text-stone-950 sm:text-3xl">
            We could not complete this search.
          </h1>
          <p className="mt-3 max-w-2xl leading-7 text-stone-700">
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
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
            Multiple matches
          </p>
          <h1 className="mt-3 break-words text-2xl font-semibold text-stone-950 sm:text-3xl">
            Choose the meaning for &ldquo;{query}&rdquo;.
          </h1>
          <p className="mt-3 max-w-2xl leading-7 text-stone-700">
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
      <section className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
          No exact match
        </p>
        <h1 className="mt-3 break-words text-2xl font-semibold text-stone-950 sm:text-3xl">
          No results for &ldquo;{query}&rdquo;.
        </h1>
        {result.suggestions.length > 0 ? (
          <>
            <p className="mt-3 max-w-2xl leading-7 text-stone-700">
              Try one of these nearby matches.
            </p>
            <div className="mt-6 grid gap-3">
              {result.suggestions.map((suggestion) => (
                <SuggestionCard
                  key={`${suggestion.lemma.id}:${suggestion.normalizedText}`}
                  suggestion={suggestion}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="mt-6 rounded-lg border border-stone-300 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-stone-950">
              Nothing close was found.
            </h2>
            <p className="mt-2 leading-7 text-stone-700">
              Try another spelling, remove accents, or search for a simpler root
              form.
            </p>
            <SearchTips />
          </div>
        )}
      </section>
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
        <header className="border-b border-stone-300 pb-6">
          <Link
            href="/"
            className="text-sm font-semibold text-emerald-800 hover:text-emerald-950"
          >
            English-Portuguese Dictionary
          </Link>
          <div className="mt-5">
            <SearchBox defaultQuery={query} />
          </div>
        </header>
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}

function SearchTips() {
  return (
    <dl className="mt-5 grid gap-3 border-t border-stone-200 pt-5 text-sm sm:grid-cols-3">
      <div>
        <dt className="font-semibold text-stone-950">Portuguese forms</dt>
        <dd className="mt-1 leading-6 text-stone-700">bebo, casas, como</dd>
      </div>
      <div>
        <dt className="font-semibold text-stone-950">English terms</dt>
        <dd className="mt-1 leading-6 text-stone-700">drink, house, how</dd>
      </div>
      <div>
        <dt className="font-semibold text-stone-950">Root lemmas</dt>
        <dd className="mt-1 leading-6 text-stone-700">beber, casa, comer</dd>
      </div>
    </dl>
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
    unique: match.matchKind === "lemma",
  });
  const isInflectedMatch = match.matchKind !== "lemma";

  return (
    <Link
      href={href}
      className="block min-w-0 rounded-lg border border-stone-300 bg-white p-4 shadow-sm transition hover:border-emerald-700 hover:shadow-md sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
            Matched term
          </p>
          <h2 className="mt-1 break-words text-xl font-semibold text-stone-950 sm:text-2xl">
            {match.matchedText}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.08em] text-stone-700">
            {formatPartOfSpeech(match.lemma.partOfSpeech)}
          </span>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.08em] text-emerald-800">
            {formatLanguage(match.lemma.language)}
          </span>
        </div>
      </div>
      <dl className="mt-4 grid min-w-0 gap-3 text-sm sm:grid-cols-3">
        <div className="min-w-0">
          <dt className="font-semibold text-stone-950">Root lemma</dt>
          <dd className="mt-1 break-words text-stone-700">
            {match.lemma.text}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="font-semibold text-stone-950">Language</dt>
          <dd className="mt-1 break-words text-stone-700">
            {formatLanguage(match.lemma.language)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="font-semibold text-stone-950">Part of speech</dt>
          <dd className="mt-1 break-words text-stone-700">
            {formatPartOfSpeech(match.lemma.partOfSpeech)}
          </dd>
        </div>
      </dl>
      <div className="mt-4 grid min-w-0 gap-2 text-sm leading-6 text-stone-700">
        <p className="break-words">
          <span className="font-semibold text-stone-950">
            Short definition:{" "}
          </span>
          {match.lemma.shortDefinition ?? describeMatch(match)}
        </p>
        {isInflectedMatch ? (
          <p className="break-words">
            <span className="font-semibold text-stone-950">
              Inflected form:{" "}
            </span>
            {describeInflectedMatch(match)}
          </p>
        ) : null}
      </div>
      {match.description && !isInflectedMatch ? (
        <p className="mt-3 break-words text-sm leading-6 text-stone-600">
          {match.description}
        </p>
      ) : null}
      <p className="mt-4 text-sm font-semibold text-emerald-800">
        Open entry
      </p>
    </Link>
  );
}

function SuggestionCard({
  suggestion,
}: Readonly<{
  suggestion: SearchSuggestion;
}>) {
  const href = buildLemmaHref(suggestion.lemma, {
    form: suggestion.source === "form" ? suggestion.text : undefined,
  });

  return (
    <Link
      href={href}
      className="block min-w-0 rounded-lg border border-stone-300 bg-white p-4 shadow-sm transition hover:border-emerald-700 hover:shadow-md sm:p-5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h2 className="break-words text-xl font-semibold text-stone-950">
          {suggestion.text}
        </h2>
        <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.08em] text-stone-700">
          {formatPartOfSpeech(suggestion.lemma.partOfSpeech)}
        </span>
      </div>
      <p className="mt-3 break-words text-sm leading-6 text-stone-700">
        {suggestion.description ??
          `Open ${suggestion.lemma.text} in the dictionary.`}
      </p>
    </Link>
  );
}

function getSingleParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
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

function formatPartOfSpeech(partOfSpeech: string) {
  return partOfSpeech.toLocaleLowerCase().replace(/_/g, " ");
}

function formatLanguage(language: string) {
  return language === "PT" ? "Portuguese" : "English";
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

function formatMorphology(
  morphology: NonNullable<SearchMatch["morphology"]>,
) {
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
