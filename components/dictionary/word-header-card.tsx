import { Language, PartOfSpeech, type UsageLabel } from "@prisma/client";
import Link from "next/link";
import { Fragment } from "react";
import { PronunciationButtons } from "@/components/ui/play-aloud-button";
import { getPronunciationUrls } from "@/lib/dictionary/pronunciation";
import {
  generateWordSummaryParts,
  type WordSummaryInput,
} from "@/lib/dictionary/word-summary";
import { NOMINAL_FORM_GUIDE_PATHS } from "@/lib/grammar/guides";
import GenderPill from "./gender-pill";
import LanguagePill from "./language-pill";
import PartOfSpeechPill from "./part-of-speech-pill";
import UsageLabels from "./usage-labels";
import ContractionBreakdown from "./contraction-breakdown";
import WordForms from "./word-forms";
import type { WordForm } from "@/lib/dictionary/word-forms";

type WordHeaderCardProps = WordSummaryInput & {
  usageLabels: readonly UsageLabel[];
  contractionParts: readonly string[];
  verbGerundForm: string | null; // e.g. comendo
  verbParticipleForms: readonly string[]; // e.g. bem-querido, bem-quisto
  forms?: readonly WordForm[];
  searchedForm?: string;
};

const WordHeaderCard = ({
  language,
  partOfSpeech,
  lemma,
  verbGerundForm,
  verbParticipleForms,
  gender,
  isIrregular,
  translations,
  usageLabels,
  contractionParts,
  forms = [],
  searchedForm = "",
}: WordHeaderCardProps) => {
  const isPortuguese = language === Language.PT;
  const verbForms = [
    {
      kind: "infinitive",
      label: isPortuguese ? "Infinitivo" : "Base form",
      spellings: [lemma],
      href: isPortuguese ? NOMINAL_FORM_GUIDE_PATHS.infinitive : null,
      ariaLabel: "Learn about the Portuguese infinitive",
    },
    {
      kind: "gerund",
      label: isPortuguese ? "Gerúndio" : "Present participle",
      spellings: verbGerundForm ? [verbGerundForm] : [],
      href: isPortuguese ? NOMINAL_FORM_GUIDE_PATHS.gerund : null,
      ariaLabel: "Learn about the Portuguese gerund",
    },
    {
      kind: "participle",
      label: isPortuguese ? "Particípio" : "Past participle",
      spellings: verbParticipleForms,
      href: isPortuguese ? NOMINAL_FORM_GUIDE_PATHS.participle : null,
      ariaLabel: "Learn about the Portuguese past participle",
    },
  ];

  return (
    <header className="mb-8 rounded-xl border border-border bg-card p-6 sm:p-8">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
        <div className="min-w-0 flex-1">
          <UsageLabels
            labels={usageLabels}
            separator=" · "
            className="mb-2 block text-lg"
          />
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <h1 className="mt-1 min-w-0 font-serif text-5xl leading-none text-card-foreground sm:text-6xl">
              {lemma}
            </h1>
            {isPortuguese && lemma.trim() ? (
              <PronunciationButtons spelling={lemma} urls={getPronunciationUrls(lemma)} size="sm" />
            ) : null}
          </div>
          <p className="mt-3 text-lg text-muted-foreground text-pretty">
            {generateWordSummaryParts({
              gender,
              isIrregular,
              language,
              lemma,
              partOfSpeech,
              translations,
            }).map(({ type, value }, index) =>
              type === "element" ? <strong key={index}>{value}</strong> : value,
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5 sm:-mt-2 sm:-mr-2">
          <LanguagePill language={language} size="compact" />
          <PartOfSpeechPill partOfSpeech={partOfSpeech} size="compact" />
          {gender && <GenderPill gender={gender} size="compact" />}
        </div>
      </div>

      {partOfSpeech === PartOfSpeech.CONTRACTION && contractionParts.length >= 2 ? (
        <div className="mt-6 border-t border-border pt-5">
          <ContractionBreakdown parts={contractionParts} result={lemma} />
        </div>
      ) : null}

      <WordForms forms={forms} language={language} searchedForm={searchedForm} />

      {/* Nominal forms strip for verbs only */}
      {partOfSpeech === PartOfSpeech.VERB ? (
        <div className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
          {verbForms.map(({ ariaLabel, href, kind, label, spellings }) => (
            <div key={kind} className="min-w-0 bg-card px-4 py-3">
              {href ? (
                <Link
                  href={href}
                  aria-label={ariaLabel}
                  className="inline-flex rounded-sm text-xs uppercase tracking-wide text-muted-foreground hover:text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {label}
                </Link>
              ) : (
                <span className="text-xs uppercase tracking-wide text-muted-foreground">
                  {label}
                </span>
              )}
              <p className="mt-0.5 font-serif text-xl text-card-foreground">
                {isPortuguese && kind !== "infinitive" && spellings.length > 0
                  ? spellings.map((spelling, index) => (
                    <Fragment key={index}>
                      {index > 0 ? " / " : null}
                      <span className="inline-flex max-w-full flex-wrap items-center gap-1.5 align-middle">
                        <span className="min-w-0 break-words">{spelling}</span>
                        {spelling.trim() ? (
                          <PronunciationButtons spelling={spelling} urls={getPronunciationUrls(spelling)} />
                        ) : null}
                      </span>
                    </Fragment>
                  ))
                  : spellings.join(" / ") || "—"}
              </p>
            </div>
          ))}
        </div>
      ) : null}
    </header>
  );
};

export default WordHeaderCard;
