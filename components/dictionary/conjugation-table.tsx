"use client";

import type { ConjugationForm, Lemma } from "@prisma/client";
import { TenseCard } from "@/components/dictionary/tense-card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { formatLabelFromKey } from "@/lib/dictionary/formatters";
import type { PronunciationUrls } from "@/lib/dictionary/pronunciation";
import { findSearchedForms } from "@/lib/dictionary/word-forms";

type ConjugationTableProps = {
  lemma: Lemma & {
    conjugations: ConjugationForm[];
  };
  pronunciationByConjugationId?: Partial<Record<string, PronunciationUrls>>;
  searchedForm?: string;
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

const ConjugationTable = ({
  lemma,
  pronunciationByConjugationId,
  searchedForm = "",
}: ConjugationTableProps) => {
  const displayedConjugations = lemma.conjugations.filter(
    ({ mood }) => !HIDDEN_MOODS.has(mood),
  );
  const moods = [
    ...new Set(
      displayedConjugations.map(({ mood }) => mood),
    ),
  ].sort((left, right) =>
    compareByPreferredOrder(left, right, MOOD_ORDER),
  );
  const stem = getVerbStem(lemma.text);
  const isLemma = searchedForm.trim().normalize("NFC").toLocaleLowerCase("pt")
    === lemma.text.trim().normalize("NFC").toLocaleLowerCase("pt");
  const matches = isLemma ? [] : findSearchedForms(
    displayedConjugations
      .filter(({ isDefective }) => !isDefective)
      .map((conjugation) => ({
        term: conjugation.form,
        normalizedTerm: conjugation.normalizedForm,
        conjugation,
      })),
    searchedForm,
  );
  const matchedConjugationIds = new Set(matches.map(({ conjugation }) => conjugation.id));
  const defaultMood = moods.find((mood) =>
    matches.some(({ conjugation }) => conjugation.mood === mood),
  ) ?? moods[0];

  return (
    <Tabs
      key={JSON.stringify([lemma.id, searchedForm])}
      defaultValue={defaultMood}
      className="gap-0"
    >
      <div className="sticky top-0 z-10 -mx-4 mb-6 bg-background/85 px-4 py-3 backdrop-blur">
        <TabsList
          aria-label="Verb moods"
          className="h-auto w-full justify-start gap-1 overflow-x-auto overflow-y-hidden border border-border bg-muted p-1 shadow-sm group-data-horizontal/tabs:h-auto"
        >
          {moods.map((mood) => {
            const [name, english] = getLabel(MOOD_LABELS, mood);

            return (
              <TabsTrigger
                key={mood}
                value={mood}
                className="conjugation-mood-tab px-4 py-2 text-muted-foreground data-active:shadow-sm"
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
                matchedConjugationIds={matchedConjugationIds}
                pronunciationByConjugationId={pronunciationByConjugationId}
              />
            ))}
          </TabsContent>
        );
      })}
    </Tabs>
  );
};

export default ConjugationTable;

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
  return labels[value] ?? [formatLabelFromKey(value), formatLabelFromKey(value)];
}
