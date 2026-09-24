import { Language, UsageLabel } from "@prisma/client";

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
  usageLabels: readonly UsageLabel[];
  examples: readonly DefinitionExample[];
};

export type DefinitionSense = {
  id: string;
  order: number;
  textEn: string;
  textPt: string | null;
  usageLabels: readonly UsageLabel[];
  translations: readonly DefinitionTranslation[];
  examples: readonly DefinitionExample[];
};
