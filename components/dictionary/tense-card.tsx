import type { ConjugationForm, PortugueseUsageRegion } from "@prisma/client";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CloudRain,
  History,
  InfinityIcon,
  Send,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { getConjugationGuideHref } from "@/lib/grammar/guides";
import { formatLabelFromKey } from "@/lib/dictionary/formatters";
import {
  VerbFormCard,
  VerbFormText,
} from "@/components/dictionary/verb-form-card";

const TENSE_LABELS: Record<string, readonly [string, string]> = {
  affirmative: ["Afirmativo", "Affirmative"],
  future: ["Futuro", "Future"],
  impersonal: ["Impessoal", "Impersonal"],
  imperfect: ["Imperfeito", "Imperfect"],
  negative: ["Negativo", "Negative"],
  past: ["Passado", "Past"],
  personal: ["Pessoal", "Personal"],
  pluperfect: ["Mais-que-perfeito", "Pluperfect"],
  present: ["Presente", "Present"],
  preterite: ["Pretérito perfeito", "Preterite"],
};

const TENSE_ICONS: Record<
  string,
  { icon: LucideIcon; className: string }
> = {
  affirmative: { icon: CheckCircle2, className: "text-primary" },
  future: { icon: Send, className: "text-info" },
  impersonal: { icon: InfinityIcon, className: "text-primary" },
  imperfect: { icon: CloudRain, className: "text-info" },
  negative: { icon: Ban, className: "text-destructive" },
  past: { icon: Clock3, className: "text-warning" },
  personal: { icon: Users, className: "text-primary" },
  pluperfect: { icon: History, className: "text-primary" },
  present: { icon: Sun, className: "text-primary" },
  preterite: {
    icon: CalendarDays,
    className: "text-warning",
  },
};

const PERSON_ROWS = [
  { person: "first", number: "singular", pronoun: "eu" },
  { person: "second", number: "singular", pronoun: "tu" },
  { person: "third", number: "singular", pronoun: "ele/ela/você" },
  { person: "first", number: "plural", pronoun: "nós" },
  { person: "second", number: "plural", pronoun: "vós" },
  { person: "third", number: "plural", pronoun: "eles/elas/vocês" },
] as const;

const REGION_LABELS: Record<PortugueseUsageRegion, string> = {
  BRAZIL: "Brazil",
  PORTUGAL: "Portugal",
};

type TenseCardProps = {
  mood: string;
  tense: string;
  conjugations: ConjugationForm[];
  stem: string;
  matchedConjugationIds?: ReadonlySet<string>;
};

export function TenseCard({
  mood,
  tense,
  conjugations,
  stem,
  matchedConjugationIds,
}: TenseCardProps) {
  const [name, english] = getTenseLabel(tense);
  const guideHref = getConjugationGuideHref(mood, tense);
  const tenseIcon = TENSE_ICONS[tense] ?? {
    icon: Clock3,
    className: "text-primary",
  };
  const TenseIcon = tenseIcon.icon;
  const hasPersonalForms = conjugations.some(
    ({ person, number }) => person && number,
  );

  return (
    <VerbFormCard
      title={name}
      subtitle={english}
      icon={TenseIcon}
      iconClassName={tenseIcon.className}
      footer={
        guideHref ? (
          <Link
            href={guideHref}
            aria-label={`Learn how to use ${name}`}
            className="inline-flex rounded-sm text-xs font-semibold text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Learn how to use this form →
          </Link>
        ) : null
      }
    >
      {hasPersonalForms ? (
        <dl className="flex-1 divide-y divide-border/60">
          {PERSON_ROWS.map((personRow) => {
            const matchingConjugations = conjugations.filter(
              ({ person, number }) =>
                person === personRow.person && number === personRow.number,
            );

            return (
              <div
                key={`${personRow.person}:${personRow.number}`}
                className="flex items-baseline justify-between gap-3 px-4 py-2"
              >
                <dt className="flex min-w-0 items-baseline gap-1.5">
                  <span className="truncate text-sm text-muted-foreground">
                    {personRow.pronoun}
                  </span>
                </dt>
                <dd className="flex min-w-0 flex-col gap-1 text-right font-medium tracking-tight text-card-foreground tabular-nums">
                  {matchingConjugations.length ? (
                    matchingConjugations.map((conjugation) => (
                      <ConjugationVariant
                        key={conjugation.id}
                        conjugation={conjugation}
                        stem={stem}
                        isSearchedForm={matchedConjugationIds?.has(conjugation.id)}
                      />
                    ))
                  ) : (
                    <VerbFormText form={null} stem={stem} />
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <ul className="flex-1 divide-y divide-border/60">
          {conjugations.map((conjugation) => (
            <li
              key={conjugation.id}
              className="px-4 py-3 text-right font-medium tracking-tight text-card-foreground"
            >
              <ConjugationVariant
                conjugation={conjugation}
                stem={stem}
                isSearchedForm={matchedConjugationIds?.has(conjugation.id)}
              />
            </li>
          ))}
        </ul>
      )}

    </VerbFormCard>
  );
}

function ConjugationVariant({
  conjugation,
  stem,
  isSearchedForm = false,
}: {
  conjugation: ConjugationForm;
  stem: string;
  isSearchedForm?: boolean;
}) {
  const highlight = isSearchedForm && !conjugation.isDefective;

  return (
    <div className="flex flex-wrap items-baseline justify-end gap-x-1.5">
      <span
        data-searched-form={highlight ? "true" : undefined}
        className={`min-w-0 break-words ${
          highlight ? "rounded-sm bg-primary/10 px-1 py-0.5 ring-1 ring-primary/30" : ""
        }`}
      >
        {conjugation.isDefective ? (
          <span className="text-xs font-normal tracking-normal text-muted-foreground">Defective</span>
        ) : (
          <VerbFormText form={conjugation.form} stem={stem} />
        )}
        {highlight ? <span className="sr-only">(searched form)</span> : null}
      </span>
      {conjugation.usageRegion ? (
        <span className="text-xs font-normal tracking-normal text-muted-foreground">
          ({REGION_LABELS[conjugation.usageRegion]})
        </span>
      ) : null}
    </div>
  );
}

function getTenseLabel(tense: string) {
  const fallbackLabel = formatLabelFromKey(tense);

  return TENSE_LABELS[tense] ?? [fallbackLabel, fallbackLabel];
}
