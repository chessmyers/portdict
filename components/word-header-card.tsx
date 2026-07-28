import { PartOfSpeech } from "@prisma/client";

type VerbNominalForm = {
  name: string; // e.g. Gerúndio
  form: string; // comendo
};

type WordHeaderCardProps = {
  language: string; // e.g. Portuguese
  partOfSpeech: string; // e.g. Verb
  infinitive: string; // e.g. Comer
  summary: string; // e.g. Regular -er verb meaning to eat.
  verbNominalForms: VerbNominalForm[];
};

const WordHeaderCard = ({
  language,
  partOfSpeech,
  infinitive,
  summary,
  verbNominalForms,
}: WordHeaderCardProps) => (
  <header className="mb-8 rounded-xl border border-border bg-card p-6 sm:p-8">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          {language} {partOfSpeech}
        </p>
        <h1 className="mt-1 font-serif text-5xl leading-none text-card-foreground sm:text-6xl">
          {infinitive}
        </h1>
        <p className="mt-3 text-lg text-muted-foreground text-pretty">
          {summary}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <span className="rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
          {language}
        </span>
        <span className="rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
          {partOfSpeech}
        </span>
      </div>
    </div>

    {/* Nominal forms strip for verbs only */}
    {partOfSpeech == PartOfSpeech.VERB && (
      <div className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
        {verbNominalForms.map((n) => (
          <div key={n.name} className="bg-card px-4 py-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {n.name}
            </p>
            <p className="mt-0.5 font-serif text-xl text-card-foreground">
              {n.form}
            </p>
          </div>
        ))}
      </div>
    )}
  </header>
);

export default WordHeaderCard;
