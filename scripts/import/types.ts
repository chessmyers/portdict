import type {
  FormKind, Gender, GrammaticalNumber, Language, PartOfSpeech,
  PortugueseUsageRegion, UsageLabel,
} from "@prisma/client";

export type ImportExample = { portuguese: string; english: string };
export type ImportTranslation = {
  text: string; language: Language; order: number;
  context?: string; usageLabels?: UsageLabel[];
};
export type ImportSense = {
  key: string; definitionEn: string; definitionPt: string; order: number;
  notes?: string; usageLabels?: UsageLabel[];
  translations: ImportTranslation[]; examples: ImportExample[];
};
export type ImportForm = {
  form: string; formKind?: FormKind; gender?: Gender;
  number?: GrammaticalNumber; description?: string;
};
export type ImportConjugation = {
  form: string; mood: string; tense: string;
  isDefective?: boolean;
  person?: string | null; number?: string | null; usageRegion?: PortugueseUsageRegion;
  description?: string | null;
};
export type ImportEntry = {
  key: string; text: string; language: Language; partOfSpeech: PartOfSpeech;
  contractionParts?: string[];
  gender?: Gender; isIrregular?: boolean; usageLabels?: UsageLabel[];
  notes?: string; senses: ImportSense[];
  forms?: ImportForm[]; conjugations?: ImportConjugation[];
};
export type Counts = {
  lemmas: number; senses: number; translations: number;
  examples: number; forms: number; conjugations: number;
};
export const emptyCounts = (): Counts => ({
  lemmas: 0, senses: 0, translations: 0, examples: 0, forms: 0, conjugations: 0,
});
export type Manifest = {
  directory: string;
  files: Array<{ name: string; sha256: string; entries: number }>;
  counts: Counts;
};
export type ImportMode = "import" | "dry-run" | "verify" | "update";
export type ImportOptions = { directory: string; mode: ImportMode };
