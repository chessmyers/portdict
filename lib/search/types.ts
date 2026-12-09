import type { Gender, Language, PartOfSpeech } from "@prisma/client";

export type SearchLemma = {
  id: string;
  sourceKey?: string | null;
  text: string;
  normalizedText: string;
  language: Language;
  partOfSpeech: PartOfSpeech;
  slug: string;
  gender: Gender | null;
  shortDefinition: string | null;
  contractionParts: readonly string[];
};

export type SearchMorphology = {
  form: string;
  normalizedForm: string;
  mood: string;
  tense: string;
  person: string | null;
  number: string | null;
  description: string | null;
};

export type SearchConjugationMatch = SearchMorphology & {
  id: string;
  lemma: SearchLemma;
};

export type SearchAliasMatch = {
  id: string;
  term: string;
  normalizedTerm: string;
  language: Language;
  description: string | null;
  lemma: SearchLemma;
};

export type SearchTranslationMatch = {
  text: string;
  normalizedText: string;
  lemma: SearchLemma;
};

export type SearchSuggestionCandidate = {
  text: string;
  normalizedText: string;
  source: "lemma" | "form" | "translation";
  formSource: "alias" | "conjugation" | null;
  description: string | null;
  formLabel?: string;
  lemma: SearchLemma;
};

export type SuggestionStage = "prefix" | "substring" | "typo";

export type SearchDataSource = {
  findLemmasByNormalizedText: (
    normalizedText: string,
  ) => Promise<SearchLemma[]>;
  findConjugationsByNormalizedForm: (
    normalizedForm: string,
  ) => Promise<SearchConjugationMatch[]>;
  findAliasesByNormalizedTerm: (
    normalizedTerm: string,
  ) => Promise<SearchAliasMatch[]>;
  findTranslationsByNormalizedText: (
    normalizedText: string,
  ) => Promise<SearchTranslationMatch[]>;
  findSuggestionCandidates: (
    normalizedTerm: string,
    limit: number,
    stage: SuggestionStage,
  ) => Promise<SearchSuggestionCandidate[]>;
};

export type SearchMatch = {
  lemma: SearchLemma;
  matchKind: "lemma" | "conjugation" | "alias" | "translation";
  matchedText: string;
  normalizedMatchedText: string;
  description: string | null;
  morphology: SearchMorphology | null;
};

export type SearchSuggestion = SearchSuggestionCandidate & {
  score: number;
};

export type SearchResolutionResult =
  | {
      kind: "direct";
      query: string;
      normalizedQuery: string;
      match: SearchMatch;
    }
  | {
      kind: "inflected";
      query: string;
      normalizedQuery: string;
      redirectTo: SearchLemma;
      match: SearchMatch;
    }
  | {
      kind: "ambiguous" | "translation";
      query: string;
      normalizedQuery: string;
      matches: SearchMatch[];
    }
  | {
      kind: "no_match";
      query: string;
      normalizedQuery: string;
      suggestions: SearchSuggestion[];
    };
