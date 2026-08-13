import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Languages, Lightbulb, Sprout, Type } from "lucide-react";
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
  <section className="min-w-0 text-center">
    <Image
      alt="A magnifying glass between the flags of Portugal and Brazil"
      className="mx-auto h-auto w-full max-w-sm"
      height={310}
      priority
      src="/images/wordnotfoundsmall.webp"
      width={600}
    />
    <p className="mt-1 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
      No exact match
    </p>
    <h1 className="mx-auto mt-2 max-w-3xl wrap-break-word text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
      No results for &ldquo;{query}&rdquo;.
    </h1>
    <p className="mx-auto mt-2 max-w-2xl leading-7 text-muted-foreground">
      Double-check your spelling or try a more general search.
    </p>
    {suggestions.length > 0 ? (
      <div className="mx-auto mt-8 max-w-3xl text-left">
        <p className="text-center leading-7 text-muted-foreground">
          Try one of these nearby matches.
        </p>
        <div className="mt-5 grid gap-3">
          {suggestions.map((suggestion) => (
            <SuggestionCard
              key={`${suggestion.lemma.id}:${suggestion.normalizedText}`}
              suggestion={suggestion}
            />
          ))}
        </div>
      </div>
    ) : (
      <>
        <div className="mx-auto mt-8 max-w-3xl rounded-xl border border-border bg-card p-5 text-left shadow-md sm:p-7">
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Lightbulb aria-hidden="true" className="size-5" />
            </span>
            <h2 className="text-lg font-semibold text-card-foreground">
              Nothing close was found.
            </h2>
          </div>
          <p className="mt-4 leading-7 text-muted-foreground">
            Try another spelling, remove accents, or search for a simpler root
            form.
          </p>
          <SearchTips />
        </div>
      </>
    )}
  </section>
);

export function SearchTips() {
  return (
    <dl className="mt-5 grid gap-5 border-t border-border pt-5 text-sm sm:grid-cols-3 sm:gap-0 sm:[&>div+div]:border-l sm:[&>div+div]:border-border sm:[&>div+div]:pl-6 sm:[&>div:not(:last-child)]:pr-6">
      <SearchTip
        description="Search common Portuguese words."
        examples="bebo, casas, como"
        icon={<Type aria-hidden="true" className="size-6" strokeWidth={2.25} />}
        iconClassName="bg-primary/10 text-primary"
        title="Portuguese forms"
      />
      <SearchTip
        description="See English word translations"
        examples="drink, house, how"
        icon={
          <Languages aria-hidden="true" className="size-6" strokeWidth={2.25} />
        }
        iconClassName="bg-info/10 text-info"
        title="English words"
      />
      <SearchTip
        description="Try the base form of the word."
        examples="beber, casa, comer"
        icon={
          <Sprout aria-hidden="true" className="size-6" strokeWidth={2.25} />
        }
        iconClassName="bg-accent text-warning"
        title="Root lemmas"
      />
    </dl>
  );
}

function SearchTip({
  description,
  examples,
  icon,
  iconClassName,
  title,
}: Readonly<{
  description: string;
  examples: string;
  icon: React.ReactNode;
  iconClassName: string;
  title: string;
}>) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${iconClassName}`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="font-semibold text-card-foreground">{title}</dt>
        <dd className="mt-1 leading-5 text-muted-foreground">{description}</dd>
        <dd className="mt-2">
          <span className="inline-block max-w-full wrap-break-word rounded-md border border-border bg-muted/60 px-2 py-0.5 text-xs text-muted-foreground">
            {examples}
          </span>
        </dd>
      </div>
    </div>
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
