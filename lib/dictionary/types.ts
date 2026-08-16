import { Language } from "@prisma/client";

export type DefinitionExample = {
  id: string;
  portuguese: string;
  english: string;
};

export type DefinitionTranslation = {
  id: string;
  text: string;
  language: Language;
  context: string | null;
  order: number;
  examples: readonly DefinitionExample[];
};

export type DefinitionSense = {
  id: string;
  order: number;
  textEn: string;
  textPt: string | null;
  translations: readonly DefinitionTranslation[];
  examples: readonly DefinitionExample[];
};
