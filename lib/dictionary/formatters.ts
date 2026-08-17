import { Language, type Gender } from "@prisma/client";

const GENDER_LABELS = {
  MASCULINE: "Masculine",
  FEMININE: "Feminine",
  COMMON: "Masculine or Feminine",
} satisfies Record<Gender, string>;

export function formatPartOfSpeech(partOfSpeech: string) {
  return partOfSpeech.toLocaleLowerCase().replace(/_/g, " ");
}

export function formatLanguage(language: Language) {
  return language === Language.PT ? "Portuguese" : "English";
}

export function formatGender(gender: Gender) {
  return GENDER_LABELS[gender];
}

export function formatLabelFromKey(value: string) {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1))
    .join(" ");
}
