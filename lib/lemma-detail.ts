import { normalizeSearchTerm } from "@/lib/search/normalize";

type FormMatch = {
  form: string;
  normalizedForm: string;
  mood: string;
  tense: string;
  person: string | null;
  number: string | null;
};

type AliasMatch = {
  term: string;
  normalizedTerm: string;
  description: string | null;
};

type BuildFormNoticeOptions = {
  aliases: AliasMatch[];
  conjugations: FormMatch[];
  lemmaText: string;
  searchedForm: string;
};

export type FormNotice = {
  form: string;
  description: string;
  lemmaText: string;
};

export type VerbNominalForm = {
  name: string;
  englishName: string;
  conjugatedVerb: string;
};

const PT_NOMINAL_FORM_SLOTS = [
  {
    name: "Infinitivo",
    englishName: "Infinitive",
  },
  {
    name: "Gerúndio",
    englishName: "Gerund",
  },
  {
    name: "Particípio",
    englishName: "Participle",
  },
] as const;

export function getVerbNominalForms(conjugations: ??): VerbNominalForm[] {
  return PT_NOMINAL_FORM_SLOTS.flatMap(({ name, englishName, tense }) => {
    const conjugation = conjugations.find(
      (candidate) =>
        candidate.mood === englishName && candidate.tense === tense,
    );

    return conjugation ? [{ name, form: conjugation.form }] : [];
  });
}

export function buildFormNotice({
  aliases,
  conjugations,
  lemmaText,
  searchedForm,
}: BuildFormNoticeOptions): FormNotice | null {
  const form = searchedForm.trim();

  if (!form) {
    return null;
  }

  const normalizedForm = normalizeSearchTerm(form);
  const conjugation = conjugations.find(
    (candidate) => candidate.normalizedForm === normalizedForm,
  );

  if (conjugation) {
    return {
      form,
      description: formatConjugationDescription(conjugation),
      lemmaText,
    };
  }

  const alias = aliases.find(
    (candidate) => candidate.normalizedTerm === normalizedForm,
  );

  if (!alias) {
    return null;
  }

  return {
    form,
    description: formatAliasDescription(alias.description, lemmaText),
    lemmaText,
  };
}

function formatConjugationDescription(conjugation: FormMatch) {
  return [
    formatPersonNumber(conjugation.person, conjugation.number),
    conjugation.tense,
    conjugation.mood,
  ]
    .filter(Boolean)
    .join(" ");
}

function formatPersonNumber(person: string | null, number: string | null) {
  if (person && number) {
    return `${person}-person ${number}`;
  }

  return person ?? number;
}

function formatAliasDescription(description: string | null, lemmaText: string) {
  if (!description) {
    return "a search alias";
  }

  const cleaned = description.trim().replace(/\.$/, "");
  const suffix = new RegExp(`\\s+of\\s+${escapeRegExp(lemmaText)}$`, "i");
  const withoutLemma = cleaned.replace(suffix, "");

  return lowercaseFirst(withoutLemma);
}

function lowercaseFirst(value: string) {
  return value ? `${value[0]?.toLocaleLowerCase()}${value.slice(1)}` : value;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
