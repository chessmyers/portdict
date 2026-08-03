import { Language } from "@prisma/client";

export function formatPartOfSpeech(partOfSpeech: string) {
  return partOfSpeech.toLocaleLowerCase().replace(/_/g, " ");
}

export function formatLanguage(language: Language) {
  return language === Language.PT ? "Portuguese" : "English";
}
