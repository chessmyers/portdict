import { PartOfSpeech } from "@prisma/client";
import Pill from "../ui/pill";

type WordHeaderCardProps = {
  language: string; // e.g. Portuguese
  partOfSpeech: string; // e.g. Verb
  lemma: string; // e.g. Comer
  verbGerundForm: string | null; // e.g. comendo
  verbParticipleForm: string | null; // e.g. comido
  gender: string | null; // e.g. feminine
  summary: string | null; // e.g. Regular -er verb meaning to eat.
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
        <Pill text={language} />
        <Pill text={partOfSpeech} />
        {gender && <Pill text={gender} />}
      </div>
    </div>

    {/* Nominal forms strip for verbs only */}
    {partOfSpeech == PartOfSpeech.VERB && (
      <div className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
        <div className="bg-card px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Infinitivo
          </p>
          <p className="mt-0.5 font-serif text-xl text-card-foreground">
            {lemma}
          </p>
        </div>
        <div className="bg-card px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Gerúndio
          </p>
          <p className="mt-0.5 font-serif text-xl text-card-foreground">
            {verbGerundForm}
          </p>
        </div>
        <div className="bg-card px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Particípio
          </p>
          <p className="mt-0.5 font-serif text-xl text-card-foreground">
            {verbParticipleForm}
          </p>
        </div>
      </div>
    )}
  </header>
);

export default WordHeaderCard;
