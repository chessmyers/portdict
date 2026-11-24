import { normalizeSearchTerm } from "@/lib/search/normalize";
import { describeWordForm, findSearchedForms, type WordForm } from "@/lib/dictionary/word-forms";

type FormMatch = {
  form: string;
  isDefective?: boolean;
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
} & Partial<Pick<WordForm, "formKind" | "gender" | "number">>;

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

type NominalFormSource = {
  form: string;
  isDefective?: boolean;
  mood: string;
  number?: string | null;
  person?: string | null;
  tense: string;
};

type DefinitionTranslationSource = {
  order: number;
  text: string;
};

type DefinitionSource = {
  order: number;
  translations: readonly DefinitionTranslationSource[];
};

export type VerbNominalForms = {
  gerund: string | null;
  participles: string[];
};

export type EnglishPrincipalParts = {
  base: string | null;
  pastParticiple: string | null;
  presentParticiple: string | null;
  simplePast: string | null;
  thirdPersonSingular: string | null;
};

export function getSummaryTranslations(
  definitions: readonly DefinitionSource[],
): string[] {
  const translations = [...definitions]
    .sort((left, right) => left.order - right.order)
    .map((definition) =>
      [...definition.translations].sort(
        (left, right) => left.order - right.order,
      )[0]?.text.trim(),
    )
    .filter((translation): translation is string => Boolean(translation));

  return [...new Set(translations)];
}

export function buildFormNotice({
  aliases,
  conjugations,
  lemmaText,
  searchedForm,
}: BuildFormNoticeOptions): FormNotice | null {
  const form = searchedForm.trim();
  const normalizedForm = normalizeSearchTerm(form);

  if (!normalizedForm) {
    return null;
  }

  const conjugation = conjugations.find(
    (candidate) => !candidate.isDefective && candidate.normalizedForm === normalizedForm,
  );

  if (conjugation) {
    return {
      form,
      description: formatConjugationDescription(conjugation),
      lemmaText,
    };
  }

  const matches = findSearchedForms(aliases, form);
  const alias = matches[0];

  if (!alias) {
    return null;
  }

  return {
    form,
    description: [...new Set(matches.map(describeWordForm).filter(Boolean))].join(" or ")
      || formatAliasDescription(alias.description, lemmaText),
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

export function getVerbNominalForms(
  conjugations: readonly NominalFormSource[],
): VerbNominalForms {
  function findForm(mood: string, tense: string) {
    return (
      conjugations.find(
        (candidate) =>
          !candidate.isDefective && candidate.mood === mood && candidate.tense === tense,
      )?.form ?? null
    );
  }

  return {
    gerund: findForm("gerund", "present"),
    participles: conjugations
      .filter(({ isDefective, mood, tense }) =>
        !isDefective && mood === "participle" && tense === "past")
      .map(({ form }) => form),
  };
}

export function getEnglishPrincipalParts(
  conjugations: readonly NominalFormSource[],
): EnglishPrincipalParts {
  function findForm({
    mood,
    number,
    person,
    tense,
  }: Omit<NominalFormSource, "form" | "isDefective">) {
    return (
      conjugations.find(
        (candidate) =>
          !candidate.isDefective &&
          candidate.mood === mood &&
          candidate.tense === tense &&
          (person === undefined || candidate.person === person) &&
          (number === undefined || candidate.number === number),
      )?.form ?? null
    );
  }

  return {
    base: findForm({ mood: "infinitive", tense: "impersonal" }),
    thirdPersonSingular: findForm({
      mood: "indicative",
      tense: "present",
      person: "third",
      number: "singular",
    }),
    simplePast: findForm({ mood: "indicative", tense: "past" }),
    pastParticiple: findForm({ mood: "participle", tense: "past" }),
    presentParticiple: findForm({ mood: "gerund", tense: "present" }),
  };
}
