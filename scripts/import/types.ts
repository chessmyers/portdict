import {
  Gender,
  Language,
  PartOfSpeech,
  UsageLabel,
} from "@prisma/client";

export const NORMALIZED_IMPORT_SCHEMA_VERSION = 2;

export type SourceAttribution = {
  sourceId: string;
  name: string;
  url?: string;
  license?: string;
  attribution: string;
  retrievedAt?: string;
  confidence?: number;
  sourceQuality?: number;
  isManualOverride?: boolean;
};

export type AttributedImportItem = {
  source?: string;
  attribution?: string;
  confidence?: number;
  sourceQuality?: number;
  isManualOverride?: boolean;
};

export type NormalizedExample = AttributedImportItem & {
  portuguese: string;
  english: string;
};

export type NormalizedTranslation = AttributedImportItem & {
  text: string;
  language: Language;
  usageLabels?: UsageLabel[];
  usageRegion?: "BRAZIL" | "PORTUGAL";
  targetLexemeKey?: string;
  context?: string;
  order?: number;
};

export type NormalizedSense = AttributedImportItem & {
  key: string;
  definitionEn: string;
  definitionPt: string;
  usageLabels?: UsageLabel[];
  usageRegion?: "BRAZIL" | "PORTUGAL";
  order?: number;
  examples: NormalizedExample[];
  translations?: NormalizedTranslation[];
};

export const FORM_KINDS = [
  "INFLECTION",
  "DIMINUTIVE",
  "AUGMENTATIVE",
  "SUPERLATIVE",
  "SPELLING_VARIANT",
  "ABBREVIATION",
] as const;

export type FormKind = (typeof FORM_KINDS)[number];

export type NormalizedForm = AttributedImportItem & {
  form: string;
  formKind?: FormKind;
  description?: string;
};

export type NormalizedConjugation = AttributedImportItem & {
  form: string;
  mood: string;
  tense: string;
  person?: string;
  number?: string;
  description?: string;
};

export type NormalizedLexeme = AttributedImportItem & {
  key: string;
  text: string;
  language: Language;
  partOfSpeech: PartOfSpeech;
  gender?: Gender;
  isIrregular?: boolean;
  usageRegion?: "BRAZIL" | "PORTUGAL";
  notes?: string;
  forms?: NormalizedForm[];
  senses?: NormalizedSense[];
  conjugations?: NormalizedConjugation[];
};

export type NormalizedLexicalDataset = {
  schemaVersion: typeof NORMALIZED_IMPORT_SCHEMA_VERSION;
  source: SourceAttribution;
  lexemes: NormalizedLexeme[];
};

export type ImportSourceAdapter<Input> = {
  sourceId: string;
  displayName: string;
  plannedInput: string;
  normalize(input: Input): NormalizedLexicalDataset;
};

export type ImportCounts = {
  lemmas: number;
  senses: number;
  forms: number;
  translations: number;
  examples: number;
  conjugations: number;
};
