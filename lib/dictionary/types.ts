import { Language, PortugueseUsageRegion } from "@prisma/client";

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
  usageRegion: PortugueseUsageRegion | null;
  examples: readonly DefinitionExample[];
};

export type DefinitionSense = {
  id: string;
  order: number;
  textEn: string;
  textPt: string | null;
  usageRegion: PortugueseUsageRegion | null;
  translations: readonly DefinitionTranslation[];
  examples: readonly DefinitionExample[];
};
