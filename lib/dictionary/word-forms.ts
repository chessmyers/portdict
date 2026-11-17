import type { FormKind, Gender, GrammaticalNumber, SearchAlias } from "@prisma/client";
import { normalizeSearchTerm } from "@/lib/search/normalize";

export type WordForm = Pick<
  SearchAlias,
  "term" | "normalizedTerm" | "formKind" | "gender" | "number"
>;

type FormMetadata = Partial<Pick<WordForm, "formKind" | "gender" | "number">>;

const FORM_LABELS = {
  INFLECTION: { single: "Inflection", plural: "Inflections", description: "inflected form" },
  DIMINUTIVE: { single: "Diminutive", plural: "Diminutives", description: "diminutive form" },
  AUGMENTATIVE: { single: "Augmentative", plural: "Augmentatives", description: "augmentative form" },
  SUPERLATIVE: { single: "Superlative", plural: "Superlatives", description: "superlative form" },
  SPELLING_VARIANT: { single: "Spelling variant", plural: "Spelling variants", description: "spelling variant" },
  ABBREVIATION: { single: "Abbreviation", plural: "Abbreviations", description: "abbreviation" },
} satisfies Record<FormKind, { single: string; plural: string; description: string }>;

export const FORM_GENDER_LABELS = {
  FEMININE: { short: "f.", full: "feminine" },
  MASCULINE: { short: "m.", full: "masculine" },
  COMMON: { short: "m./f.", full: "masculine or feminine" },
} satisfies Record<Gender, { short: string; full: string }>;

export const FORM_NUMBER_LABELS = {
  SINGULAR: "singular",
  PLURAL: "plural",
  BOTH: "singular and plural",
} satisfies Record<GrammaticalNumber, string>;

export function groupWordForms(forms: readonly WordForm[]) {
  const seen = new Set<string>();
  const groups: Partial<Record<FormKind, WordForm[]>> = {};

  for (const form of forms) {
    if (!form.formKind || !form.term.trim()) continue;

    const key = JSON.stringify([
      form.term.trim().normalize("NFC").toLocaleLowerCase("pt"),
      form.formKind,
      form.gender,
      form.number,
    ]);
    if (seen.has(key)) continue;
    seen.add(key);
    (groups[form.formKind] ??= []).push(form);
  }

  return (Object.keys(FORM_LABELS) as FormKind[]).flatMap((kind) => {
    const entries = groups[kind];
    if (!entries?.length) return [];

    return [{
      kind,
      label: entries.length === 1 ? FORM_LABELS[kind].single : FORM_LABELS[kind].plural,
      forms: entries,
    }];
  });
}

export function findSearchedForms<T extends Pick<WordForm, "term" | "normalizedTerm">>(
  forms: readonly T[],
  searchedForm: string,
): T[] {
  const query = searchedForm.trim();
  if (!query) return [];

  const exactQuery = query.normalize("NFC").toLocaleLowerCase("pt");
  const exactMatches = forms.filter(
    ({ term }) => term.trim().normalize("NFC").toLocaleLowerCase("pt") === exactQuery,
  );
  if (exactMatches.length) return exactMatches;

  const normalizedQuery = normalizeSearchTerm(query);
  return forms.filter(({ normalizedTerm }) => normalizedTerm === normalizedQuery);
}

export function describeWordForm({ formKind, gender, number }: FormMetadata): string | null {
  if (!formKind) return null;

  const grammar = [
    gender ? FORM_GENDER_LABELS[gender].full : null,
    number ? FORM_NUMBER_LABELS[number] : null,
  ].filter(Boolean);
  const type = formKind === "INFLECTION" && grammar.length
    ? "form"
    : FORM_LABELS[formKind].description;

  return ["the", ...grammar, type].join(" ");
}
