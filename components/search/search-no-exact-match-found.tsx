import Link from "next/link";
import { formatPartOfSpeech } from "@/lib/dictionary/formatters";
import { buildLemmaHref } from "@/lib/routes";
import type { SearchSuggestion } from "@/lib/search";

type SearchNoExactMatchFoundProps = {
  query: string;
  suggestions: SearchSuggestion[];
};

const SearchNoExactMatchFound = ({
  query,
  suggestions,
}: Readonly<SearchNoExactMatchFoundProps>) => (
  <section className="min-w-0">
    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
      No exact match
    </p>
    <h1 className="mt-3 wrap-break-word text-2xl font-semibold text-foreground sm:text-3xl">
      No results for &ldquo;{query}&rdquo;.
    </h1>
    {suggestions.length > 0 ? (
      <>
        <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">
          Try one of these nearby matches.
        </p>
        <div className="mt-6 grid gap-3">
          {suggestions.map((suggestion) => (
            <SuggestionCard
              key={`${suggestion.lemma.id}:${suggestion.normalizedText}`}
              suggestion={suggestion}
            />
          ))}
        </div>
      </>
    ) : (
      <div className="mt-6 rounded-lg border border-border bg-card p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-card-foreground">
          Nothing close was found.
        </h2>
        <p className="mt-2 leading-7 text-muted-foreground">
          Try another spelling, remove accents, or search for a simpler root
          form.
        </p>
        <SearchTips />
      </div>
    )}
  </section>
);

export function SearchTips() {
  return (
    <dl className="mt-5 grid gap-3 border-t border-border pt-5 text-sm sm:grid-cols-3">
      <div>
        <dt className="font-semibold text-card-foreground">Portuguese forms</dt>
        <dd className="mt-1 leading-6 text-muted-foreground">
          bebo, casas, como
        </dd>
      </div>
      <div>
        <dt className="font-semibold text-card-foreground">English terms</dt>
        <dd className="mt-1 leading-6 text-muted-foreground">
          drink, house, how
        </dd>
      </div>
      <div>
        <dt className="font-semibold text-card-foreground">Root lemmas</dt>
        <dd className="mt-1 leading-6 text-muted-foreground">
          beber, casa, comer
        </dd>
      </div>
    </dl>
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
      className="block min-w-0 rounded-lg border border-border bg-card p-4 shadow-sm transition hover:border-primary hover:shadow-md sm:p-5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h2 className="wrap-break-word text-xl font-semibold text-card-foreground">
          {suggestion.text}
        </h2>
        <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.08em] text-secondary-foreground">
          {formatPartOfSpeech(suggestion.lemma.partOfSpeech)}
        </span>
      </div>
      <p className="mt-3 wrap-break-word text-sm leading-6 text-muted-foreground">
        {suggestion.description ??
          `Open ${suggestion.lemma.text} in the dictionary.`}
      </p>
    </Link>
  );
}

export default SearchNoExactMatchFound;
