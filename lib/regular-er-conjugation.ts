export type SeedConjugation = {
  form: string;
  tense: string;
  mood: string;
  person?: string;
  number?: string;
  description?: string;
};

const PERSON_SLOTS = [
  { person: "first", number: "singular", pronoun: "eu" },
  { person: "second", number: "singular", pronoun: "tu" },
  { person: "third", number: "singular", pronoun: "ele/ela/você" },
  { person: "first", number: "plural", pronoun: "nós" },
  { person: "second", number: "plural", pronoun: "vós" },
  { person: "third", number: "plural", pronoun: "eles/elas/vocês" },
] as const;

export function buildRegularErSupplement(infinitive: string) {
  if (!infinitive.endsWith("er") || infinitive.length <= 2) {
    throw new Error("Expected a Portuguese -er infinitive.");
  }

  const stem = infinitive.slice(0, -2);
  const accentedStem = `${stem}ê`;

  return [
    ...personalForms("indicative", "pluperfect", [
      `${stem}era`,
      `${stem}eras`,
      `${stem}era`,
      `${accentedStem}ramos`,
      `${accentedStem}reis`,
      `${stem}eram`,
    ]),
    ...personalForms("conditional", "present", [
      `${stem}eria`,
      `${stem}erias`,
      `${stem}eria`,
      `${stem}eríamos`,
      `${stem}eríeis`,
      `${stem}eriam`,
    ]),
    ...personalForms("subjunctive", "imperfect", [
      `${stem}esse`,
      `${stem}esses`,
      `${stem}esse`,
      `${accentedStem}ssemos`,
      `${accentedStem}sseis`,
      `${stem}essem`,
    ], "que "),
    ...personalForms("subjunctive", "future", [
      infinitive,
      `${infinitive}es`,
      infinitive,
      `${infinitive}mos`,
      `${stem}erdes`,
      `${infinitive}em`,
    ], "quando "),
    ...personalForms("infinitive", "personal", [
      infinitive,
      `${infinitive}es`,
      infinitive,
      `${infinitive}mos`,
      `${stem}erdes`,
      `${infinitive}em`,
    ]),
    ...imperativeNegativeForms(stem),
    unscopedForm(infinitive, "infinitive", "impersonal", infinitive),
    unscopedForm(`${stem}endo`, "gerund", "present", `${stem}endo`),
    unscopedForm(`${stem}ido`, "participle", "past", `${stem}ido`),
  ];
}

function personalForms(
  mood: string,
  tense: string,
  forms: readonly string[],
  descriptionPrefix = "",
): SeedConjugation[] {
  return PERSON_SLOTS.map((slot, index) => ({
    form: forms[index] ?? "",
    mood,
    tense,
    person: slot.person,
    number: slot.number,
    description: `${descriptionPrefix}${slot.pronoun} ${forms[index]}`,
  }));
}

function imperativeNegativeForms(stem: string): SeedConjugation[] {
  const forms = [
    { slot: PERSON_SLOTS[1], form: `${stem}as` },
    { slot: PERSON_SLOTS[2], form: `${stem}a` },
    { slot: PERSON_SLOTS[3], form: `${stem}amos` },
    { slot: PERSON_SLOTS[4], form: `${stem}ais` },
    { slot: PERSON_SLOTS[5], form: `${stem}am` },
  ];

  return forms.map(({ slot, form }) => ({
    form: `não ${form}`,
    mood: "imperative",
    tense: "negative",
    person: slot.person,
    number: slot.number,
    description: `não ${form} ${slot.pronoun}`,
  }));
}

function unscopedForm(
  form: string,
  mood: string,
  tense: string,
  description: string,
): SeedConjugation {
  return { form, mood, tense, description };
}
