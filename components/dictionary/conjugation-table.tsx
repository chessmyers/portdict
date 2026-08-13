"use client";

import type { ConjugationForm, Lemma } from "@prisma/client";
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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { getConjugationGuideHref } from "@/lib/grammar/guides";

type ConjugationTableProps = {
  lemma: Lemma & {
    conjugations: ConjugationForm[];
  };
};

const MOOD_ORDER = [
  "indicative",
  "subjunctive",
  "imperative",
  "conditional",
];

const HIDDEN_MOODS = new Set(["infinitive", "gerund", "participle"]);

const TENSE_ORDER = [
  "present",
  "preterite",
  "imperfect",
  "pluperfect",
  "future",
  "affirmative",
  "negative",
  "personal",
  "impersonal",
  "past",
];

const MOOD_LABELS: Record<string, readonly [string, string]> = {
  conditional: ["Condicional", "Conditional"],
  gerund: ["Gerúndio", "Gerund"],
  imperative: ["Imperativo", "Imperative"],
  indicative: ["Indicativo", "Indicative"],
  infinitive: ["Infinitivo", "Infinitive"],
  participle: ["Particípio", "Participle"],
  subjunctive: ["Subjuntivo", "Subjunctive"],
};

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

const ConjugationTable = ({ lemma }: ConjugationTableProps) => {
  const moods = [
    ...new Set(
      lemma.conjugations
        .filter(({ mood }) => !HIDDEN_MOODS.has(mood))
        .map(({ mood }) => mood),
    ),
  ].sort((left, right) =>
    compareByPreferredOrder(left, right, MOOD_ORDER),
  );
  const stem = getVerbStem(lemma.text);

  return (
    <Tabs defaultValue={moods[0]} className="gap-0">
      <div className="sticky top-0 z-10 -mx-4 mb-6 bg-background/85 px-4 py-3 backdrop-blur">
        <TabsList
          aria-label="Verb moods"
          className="h-auto w-full justify-start gap-1 overflow-x-auto overflow-y-hidden border border-border bg-secondary/60 p-1 group-data-horizontal/tabs:h-auto"
        >
          {moods.map((mood) => {
            const [name, english] = getLabel(MOOD_LABELS, mood);

            return (
              <TabsTrigger
                key={mood}
                value={mood}
                className="px-4 py-2 text-muted-foreground data-active:bg-primary data-active:text-primary-foreground dark:data-active:bg-primary dark:data-active:text-primary-foreground"
              >
                {name}
                <span className="ml-1.5 hidden text-xs opacity-70 sm:inline">
                  {english}
                </span>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </div>

      {moods.map((mood) => {
        const tenses = [
          ...new Set(
            lemma.conjugations
              .filter((conjugation) => conjugation.mood === mood)
              .map(({ tense }) => tense),
          ),
        ].sort((left, right) =>
          compareByPreferredOrder(left, right, TENSE_ORDER),
        );

        return (
          <TabsContent
            key={mood}
            value={mood}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {tenses.map((tense) => (
              <TenseCard
                key={`${mood}:${tense}`}
                mood={mood}
                tense={tense}
                conjugations={lemma.conjugations.filter(
                  (conjugation) =>
                    conjugation.mood === mood &&
                    conjugation.tense === tense,
                )}
                stem={stem}
              />
            ))}
          </TabsContent>
        );
      })}
    </Tabs>
  );
};

export default ConjugationTable;

function FormText({ form, stem }: { form: string; stem: string }) {
  if (form === "—") {
    return <span className="text-muted-foreground/50">—</span>;
  }

  const [particle, word] = form.includes(" ")
    ? form.split(/ (.+)/)
    : ["", form];

  if (word.toLocaleLowerCase().startsWith(stem.toLocaleLowerCase())) {
    const root = word.slice(0, stem.length);
    const ending = word.slice(stem.length);

    return (
      <span>
        {particle ? (
          <span className="text-muted-foreground">{particle} </span>
        ) : null}
        <span>{root}</span>
        <span className="text-accent-foreground">{ending}</span>
      </span>
    );
  }

  return <span>{form}</span>;
}

export function TenseCard({
  mood,
  tense,
  conjugations,
  stem,
}: {
  mood: string;
  tense: string;
  conjugations: ConjugationTableProps["lemma"]["conjugations"];
  stem: string;
}) {
  const [name, english] = getLabel(TENSE_LABELS, tense);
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
    <div className="group flex h-full flex-col rounded-xl border border-border bg-card transition-colors hover:border-primary/40">
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-serif text-lg leading-tight text-card-foreground">
              {name}
            </h3>
            <p className="mt-0.5 text-xs text-primary">{english}</p>
          </div>
          <TenseIcon
            aria-hidden="true"
            className={`mt-0.5 size-8 shrink-0 ${tenseIcon.className}`}
            strokeWidth={1.75}
          />
        </div>
      </div>

      {hasPersonalForms ? (
        <dl className="flex-1 divide-y divide-border/60">
          {PERSON_ROWS.map((personRow) => {
            const conjugation = conjugations.find(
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
                <dd className="shrink-0 text-right font-medium tracking-tight text-card-foreground tabular-nums">
                  <FormText form={conjugation?.form ?? "—"} stem={stem} />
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
              <FormText form={conjugation.form} stem={stem} />
            </li>
          ))}
        </ul>
      )}

      {guideHref ? (
        <div className="border-t border-border px-4 py-3">
          <Link
            href={guideHref}
            aria-label={`Learn how to use ${name}`}
            className="inline-flex rounded-sm text-xs font-semibold text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Learn how to use this form →
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function getVerbStem(infinitive: string) {
  return /(?:ar|er|ir)$/i.test(infinitive)
    ? infinitive.slice(0, -2)
    : infinitive;
}

function compareByPreferredOrder(
  left: string,
  right: string,
  preferredOrder: string[],
) {
  const leftIndex = preferredOrder.indexOf(left);
  const rightIndex = preferredOrder.indexOf(right);
  const leftRank = leftIndex === -1 ? preferredOrder.length : leftIndex;
  const rightRank = rightIndex === -1 ? preferredOrder.length : rightIndex;

  return leftRank === rightRank
    ? left.localeCompare(right)
    : leftRank - rightRank;
}

function getLabel(
  labels: Record<string, readonly [string, string]>,
  value: string,
) {
  return labels[value] ?? [formatFallbackLabel(value), formatFallbackLabel(value)];
}

function formatFallbackLabel(value: string) {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1))
    .join(" ");
}
