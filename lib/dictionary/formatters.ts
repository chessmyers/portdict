import { Language } from "@prisma/client";

export function formatPartOfSpeech(partOfSpeech: string) {
  return partOfSpeech.toLocaleLowerCase().replace(/_/g, " ");
}

export function formatLanguage(language: Language) {
  return language === Language.PT ? "Portuguese" : "English";
}

export function formatLabelFromKey(value: string) {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1))
    .join(" ");
}
