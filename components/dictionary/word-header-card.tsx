import { PartOfSpeech } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { Pill } from "@/components/ui/pill";
import { NOMINAL_FORM_GUIDE_PATHS } from "@/lib/grammar/guides";
import { toTitleCase } from "@/lib/utils";

type WordHeaderCardProps = {
  language: string; // e.g. Portuguese
  partOfSpeech: string; // e.g. Verb
  lemma: string; // e.g. Comer
  verbGerundForm: string | null; // e.g. comendo
  verbParticipleForm: string | null; // e.g. comido
  gender: string | null; // e.g. feminine
  summary: string | null; // e.g. Regular -er verb meaning to eat.
};

const LANGUAGE_ICON_PATHS: Record<string, string> = {
  english: "/images/usaicon.png",
  portuguese: "/images/pticon.png",
};

const LanguagePill = ({ language }: Pick<WordHeaderCardProps, "language">) => {
  const iconPath = LANGUAGE_ICON_PATHS[language.toLocaleLowerCase()];

  return (
    <Pill
      text={toTitleCase(language)}
      icon={
        iconPath ? (
          <Image
            src={iconPath}
            alt=""
            width={16}
            height={16}
            className="size-4 shrink-0"
          />
        ) : undefined
      }
    />
  );
};

const WordHeaderCard = ({
  language,
  partOfSpeech,
  lemma,
  verbGerundForm,
  verbParticipleForm,
  gender,
  summary,
}: WordHeaderCardProps) => (
  <header className="mb-8 rounded-xl border border-border bg-card p-6 sm:p-8">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          {language} {partOfSpeech}
        </p>
        <h1 className="mt-1 font-serif text-5xl leading-none text-card-foreground sm:text-6xl">
          {lemma}
        </h1>
        <p className="mt-3 text-lg text-muted-foreground text-pretty">
          {summary}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <LanguagePill language={toTitleCase(language)} />
        <Pill text={toTitleCase(partOfSpeech)} />
        {gender && <Pill text={toTitleCase(gender)} />}
      </div>
    </div>

    {/* Nominal forms strip for verbs only */}
    {partOfSpeech == PartOfSpeech.VERB && (
      <div className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
        <div className="bg-card px-4 py-3">
          <Link
            href={NOMINAL_FORM_GUIDE_PATHS.infinitive}
            aria-label="Learn about the Portuguese infinitive"
            className="inline-flex rounded-sm text-xs uppercase tracking-wide text-muted-foreground hover:text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Infinitivo
          </Link>
          <p className="mt-0.5 font-serif text-xl text-card-foreground">
            {lemma}
          </p>
        </div>
        <div className="bg-card px-4 py-3">
          <Link
            href={NOMINAL_FORM_GUIDE_PATHS.gerund}
            aria-label="Learn about the Portuguese gerund"
            className="inline-flex rounded-sm text-xs uppercase tracking-wide text-muted-foreground hover:text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Gerúndio
          </Link>
          <p className="mt-0.5 font-serif text-xl text-card-foreground">
            {verbGerundForm}
          </p>
        </div>
        <div className="bg-card px-4 py-3">
          <Link
            href={NOMINAL_FORM_GUIDE_PATHS.participle}
            aria-label="Learn about the Portuguese past participle"
            className="inline-flex rounded-sm text-xs uppercase tracking-wide text-muted-foreground hover:text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Particípio
          </Link>
          <p className="mt-0.5 font-serif text-xl text-card-foreground">
            {verbParticipleForm}
          </p>
        </div>
      </div>
    )}
  </header>
);

export default WordHeaderCard;
