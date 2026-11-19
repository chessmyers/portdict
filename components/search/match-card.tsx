import Link from "next/link";
import ContractionBreakdown from "@/components/dictionary/contraction-breakdown";
import { ArrowUpRight } from "lucide-react";
import {
  formatGender,
  formatLanguage,
  formatLabelFromKey,
  formatPartOfSpeech,
} from "@/lib/dictionary/formatters";
import { buildLemmaHref } from "@/lib/routes";
import type { MatchCardForms } from "@/lib/search/match-card-forms";
import type { SearchMatch, SearchSuggestion } from "@/lib/search/types";

type MatchCardProps = Readonly<
  { forms?: MatchCardForms } &
    ({ match: SearchMatch; query: string } | { suggestion: SearchSuggestion })
>;

export default function MatchCard(props: MatchCardProps) {
  const { forms } = props;
  const isSuggestion = "suggestion" in props;
  const { lemma, description } = isSuggestion ? props.suggestion : props.match;
  const morphology = isSuggestion ? null : props.match.morphology;
  const isFormMatch = isSuggestion
    ? props.suggestion.source === "form"
    : props.match.matchKind === "alias" || props.match.matchKind === "conjugation";
  const isTranslationMatch = isSuggestion
    ? props.suggestion.source === "translation"
    : props.match.matchKind === "translation";
  const matchedText = isSuggestion ? props.suggestion.text : props.match.matchedText;
  const query = isSuggestion ? props.suggestion.text : props.query;
  const href = buildLemmaHref(lemma, {
    form: isFormMatch ? query : undefined,
  });
  const rows: { label: string; value: string }[] = [];

  if (lemma.partOfSpeech === "NOUN" && lemma.gender) {
    rows.push({ label: "Gender", value: formatGender(lemma.gender) });
  }

  if (lemma.partOfSpeech === "ADJECTIVE" && forms?.feminine.length) {
    rows.push({ label: "Feminine", value: forms.feminine.join(" / ") });
  }

  if (
    (lemma.partOfSpeech === "NOUN" || lemma.partOfSpeech === "ADJECTIVE") &&
    forms?.plural.length
  ) {
    rows.push({ label: "Plural", value: forms.plural.join(" / ") });
  }

  if (!isSuggestion && props.match.matchKind === "conjugation" && morphology) {
    const personNumber = [formatPerson(morphology.person), morphology.number]
      .filter(Boolean)
      .join(" ");

    for (const [label, value] of [
      ["Person", personNumber],
      ["Tense", morphology.tense],
      ["Mood", morphology.mood],
    ]) {
      if (value.trim()) {
        rows.push({
          label,
          value:
            label === "Person"
              ? value.charAt(0).toLocaleUpperCase() + value.slice(1)
              : formatLabelFromKey(value),
        });
      }
    }
  }

  return (
    <Link
      href={href}
      className="group grid min-w-0 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm transition hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:grid-cols-[minmax(0,42fr)_minmax(0,58fr)]"
    >
      <div className="flex min-w-0 flex-col bg-primary/10 p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
          {isSuggestion
            ? isFormMatch
              ? "Suggested root lemma"
              : "Suggested entry"
            : isFormMatch
              ? "Root lemma"
              : "Matched entry"}
        </p>
        <h2
          lang={lemma.language === "PT" ? "pt" : "en"}
          className="mt-4 wrap-break-word font-(family-name:--font-serif) text-4xl leading-tight sm:text-5xl"
        >
          {lemma.text}
        </h2>
        <p className="mt-5 pt-2 text-sm text-muted-foreground sm:mt-auto sm:pt-8">
          {formatLanguage(lemma.language)}
          <span aria-hidden="true"> · </span>
          <span className="sr-only">, </span>
          <span className="font-(family-name:--font-serif) text-base italic">
            {formatPartOfSpeech(lemma.partOfSpeech)}
          </span>
        </p>
      </div>
      <div className="flex min-w-0 flex-col items-start gap-5 p-5 sm:p-6">
        <div className="w-full min-w-0">
          <p className="text-sm text-muted-foreground">Meaning</p>
          <p className="mt-2 wrap-break-word font-(family-name:--font-serif) text-xl leading-relaxed">
            {lemma.shortDefinition?.trim() || "No short definition available."}
          </p>
        </div>
        {isFormMatch || isTranslationMatch ? (
          <div className="flex w-full min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-sm text-muted-foreground">
              {isTranslationMatch
                ? "English translation"
                : isSuggestion ? "Suggested form" : "Matched form"}
            </p>
            <p
              lang={isTranslationMatch || lemma.language === "EN" ? "en" : "pt"}
              className="min-w-0 wrap-break-word font-(family-name:--font-serif) text-3xl"
            >
              {matchedText}
            </p>
          </div>
        ) : null}
        {lemma.partOfSpeech === "CONTRACTION" ? (
          <ContractionBreakdown parts={lemma.contractionParts} result={lemma.text} />
        ) : null}
        {rows.length > 0 ? (
          <dl className="grid w-full min-w-0 gap-2 border-t border-border pt-4 text-sm">
            {rows.map(({ label, value }) => (
              <div
                key={label}
                className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-4"
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="wrap-break-word text-right font-semibold">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {(isSuggestion || props.match.matchKind === "alias") && description?.trim() ? (
          <p className="wrap-break-word text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
        <span className="mt-auto inline-flex max-w-full items-center gap-3 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition group-hover:bg-primary/85">
          <span className="min-w-0 wrap-break-word">
            {isSuggestion
              ? `Explore ${lemma.text}`
              : isFormMatch
                ? `Open ${lemma.text}`
                : "Open entry"}
          </span>
          <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
        </span>
      </div>
    </Link>
  );
}

function formatPerson(person: string | null) {
  if (person && ["first", "second", "third"].includes(person)) {
    return `${person}-person`;
  }

  return person;
}
