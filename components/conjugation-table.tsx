type Conjugation = {
  id: string;
  form: string;
  mood: string;
  tense: string;
  person: string | null;
  number: string | null;
  description: string | null;
};

type ConjugationTableProps = {
  conjugations: Conjugation[];
};

type Label = {
  portuguese: string;
  english: string;
};

type PersonRow = {
  person: string;
  number: string;
  portuguese: string;
  english: string;
};

type ConjugationSection = {
  mood: string;
  tense: string;
  label: {
    mood: Label;
    tense: Label;
  };
  formsBySlot: Map<string, Conjugation>;
  unscopedForms: Conjugation[];
};

const PERSON_ROWS: PersonRow[] = [
  {
    person: "first",
    number: "singular",
    portuguese: "eu",
    english: "1st singular",
  },
  {
    person: "second",
    number: "singular",
    portuguese: "tu",
    english: "2nd singular",
  },
  {
    person: "third",
    number: "singular",
    portuguese: "ele/ela/você",
    english: "3rd singular",
  },
  {
    person: "first",
    number: "plural",
    portuguese: "nós",
    english: "1st plural",
  },
  {
    person: "second",
    number: "plural",
    portuguese: "vós",
    english: "2nd plural",
  },
  {
    person: "third",
    number: "plural",
    portuguese: "eles/elas/vocês",
    english: "3rd plural",
  },
];

const MOOD_LABELS: Record<string, Label> = {
  conditional: {
    portuguese: "Condicional",
    english: "Conditional",
  },
  gerund: {
    portuguese: "Gerúndio",
    english: "Gerund",
  },
  imperative: {
    portuguese: "Imperativo",
    english: "Imperative",
  },
  indicative: {
    portuguese: "Indicativo",
    english: "Indicative",
  },
  infinitive: {
    portuguese: "Infinitivo",
    english: "Infinitive",
  },
  participle: {
    portuguese: "Particípio",
    english: "Participle",
  },
  subjunctive: {
    portuguese: "Subjuntivo",
    english: "Subjunctive",
  },
};

const TENSE_LABELS: Record<string, Label> = {
  affirmative: {
    portuguese: "Afirmativo",
    english: "Affirmative",
  },
  future: {
    portuguese: "Futuro",
    english: "Future",
  },
  impersonal: {
    portuguese: "Impessoal",
    english: "Impersonal",
  },
  imperfect: {
    portuguese: "Imperfeito",
    english: "Imperfect",
  },
  negative: {
    portuguese: "Negativo",
    english: "Negative",
  },
  past: {
    portuguese: "Passado",
    english: "Past",
  },
  personal: {
    portuguese: "Pessoal",
    english: "Personal",
  },
  pluperfect: {
    portuguese: "Mais-que-perfeito",
    english: "Pluperfect",
  },
  present: {
    portuguese: "Presente",
    english: "Present",
  },
  preterite: {
    portuguese: "Pretérito perfeito",
    english: "Preterite",
  },
};

const SECTION_ORDER = [
  "indicative:present",
  "indicative:preterite",
  "indicative:imperfect",
  "indicative:pluperfect",
  "indicative:future",
  "conditional:present",
  "subjunctive:present",
  "subjunctive:imperfect",
  "subjunctive:future",
  "imperative:affirmative",
  "imperative:negative",
  "infinitive:personal",
  "infinitive:impersonal",
  "gerund:present",
  "participle:past",
];

export function ConjugationTable({ conjugations }: ConjugationTableProps) {
  const sections = groupConjugations(conjugations);

  return (
    <div className="grid gap-5">
      {sections.map((section) => (
        <section
          key={`${section.mood}:${section.tense}`}
          className="min-w-0 overflow-hidden rounded-md border border-stone-300 bg-white shadow-sm"
        >
          <div className="border-b border-stone-200 bg-stone-50 px-4 py-3">
            <h3 className="break-words text-base font-semibold text-stone-950">
              {section.label.tense.portuguese}
            </h3>
            <p className="mt-0.5 break-words text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
              {section.label.mood.portuguese} ·{" "}
              {section.label.tense.english} {section.label.mood.english}
            </p>
          </div>

          {section.formsBySlot.size > 0 ? (
            <div className="text-sm">
              <div className="hidden border-b border-stone-200 px-4 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-stone-500 sm:grid sm:grid-cols-[minmax(10rem,1.4fr)_minmax(7rem,0.8fr)_minmax(10rem,1fr)]">
                <span>Pessoa</span>
                <span>Forma</span>
                <span>Uso</span>
              </div>

              <div className="divide-y divide-stone-100">
                {PERSON_ROWS.map((row) => {
                  const conjugation = section.formsBySlot.get(
                    getSlotKey(row.person, row.number),
                  );

                  return (
                    <div
                      key={`${section.mood}:${section.tense}:${row.person}:${row.number}`}
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 px-4 py-2.5 sm:grid-cols-[minmax(10rem,1.4fr)_minmax(7rem,0.8fr)_minmax(10rem,1fr)] sm:items-center"
                    >
                      <div className="min-w-0 break-words font-medium text-stone-800">
                        <span>{row.portuguese}</span>
                        <span className="ml-2 text-xs font-normal text-stone-500">
                          {row.english}
                        </span>
                      </div>
                      <div className="min-w-0 break-words font-semibold text-stone-950 sm:text-left">
                        {conjugation?.form ?? (
                          <span className="font-normal text-stone-400">
                            Sem forma
                          </span>
                        )}
                      </div>
                      <div className="col-span-2 min-w-0 break-words text-xs text-stone-600 sm:col-span-1 sm:text-sm">
                        {conjugation?.description ?? (
                          <span className="text-stone-400">
                            Não usado nesta pessoa.
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {section.unscopedForms.length > 0 ? (
            <ul className="divide-y divide-stone-100 text-sm">
              {section.unscopedForms.map((conjugation) => (
                <li
                  className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(7rem,0.8fr)_minmax(10rem,1fr)]"
                  key={conjugation.id}
                >
                  <span className="break-words font-semibold text-stone-950">
                    {conjugation.form}
                  </span>
                  <span className="break-words text-stone-600">
                    {conjugation.description}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
    </div>
  );
}

function groupConjugations(conjugations: Conjugation[]) {
  const sectionsByKey = new Map<string, ConjugationSection>();

  for (const conjugation of conjugations) {
    const sectionKey = getSectionKey(conjugation.mood, conjugation.tense);
    const existingSection = sectionsByKey.get(sectionKey);
    const section =
      existingSection ??
      createSection(conjugation.mood, conjugation.tense);

    if (conjugation.person && conjugation.number) {
      section.formsBySlot.set(
        getSlotKey(conjugation.person, conjugation.number),
        conjugation,
      );
    } else {
      section.unscopedForms.push(conjugation);
    }

    if (!existingSection) {
      sectionsByKey.set(sectionKey, section);
    }
  }

  return [...sectionsByKey.values()].sort(compareSections);
}

function createSection(mood: string, tense: string): ConjugationSection {
  return {
    mood,
    tense,
    label: {
      mood: MOOD_LABELS[mood] ?? formatFallbackLabel(mood),
      tense: TENSE_LABELS[tense] ?? formatFallbackLabel(tense),
    },
    formsBySlot: new Map(),
    unscopedForms: [],
  };
}

function compareSections(left: ConjugationSection, right: ConjugationSection) {
  const leftRank = getSectionRank(left);
  const rightRank = getSectionRank(right);

  if (leftRank !== rightRank) {
    return leftRank - rightRank;
  }

  const moodOrder = left.label.mood.english.localeCompare(
    right.label.mood.english,
  );

  if (moodOrder !== 0) {
    return moodOrder;
  }

  return left.label.tense.english.localeCompare(right.label.tense.english);
}

function getSectionRank(section: ConjugationSection) {
  const index = SECTION_ORDER.indexOf(getSectionKey(section.mood, section.tense));

  return index === -1 ? SECTION_ORDER.length : index;
}

function getSectionKey(mood: string, tense: string) {
  return `${mood}:${tense}`;
}

function getSlotKey(person: string, number: string) {
  return `${person}:${number}`;
}

function formatFallbackLabel(value: string): Label {
  const label = value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1))
    .join(" ");

  return {
    portuguese: label || "Outro",
    english: label || "Other",
  };
}
