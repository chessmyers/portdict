import type { Gender, Language, PartOfSpeech } from "@prisma/client";

export type SearchLemma = {
  id: string;
  text: string;
  normalizedText: string;
  language: Language;
  partOfSpeech: PartOfSpeech;
  slug: string;
  gender: Gender | null;
  shortDefinition: string | null;
  confidence: number;
  sourceQuality: number;
  isManualOverride: boolean;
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
  confidence: number;
  sourceQuality: number;
  isManualOverride: boolean;
  lemma: SearchLemma;
};

export type SearchAliasMatch = {
  id: string;
  term: string;
  normalizedTerm: string;
  language: Language;
  description: string | null;
  confidence: number;
  sourceQuality: number;
  isManualOverride: boolean;
  lemma: SearchLemma;
};

export type SearchSuggestionCandidate = {
  text: string;
  normalizedText: string;
  source: "lemma" | "form";
  formSource: "alias" | "conjugation" | null;
  description: string | null;
  confidence: number;
  sourceQuality: number;
  isManualOverride: boolean;
  lemma: SearchLemma;
};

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
  findSuggestionCandidates: (
    normalizedTerm: string,
    limit: number,
  ) => Promise<SearchSuggestionCandidate[]>;
};

export type SearchMatch = {
  lemma: SearchLemma;
  matchKind: "lemma" | "conjugation" | "alias";
  matchedText: string;
  normalizedMatchedText: string;
  description: string | null;
  morphology: SearchMorphology | null;
  confidence: number;
  sourceQuality: number;
  isManualOverride: boolean;
};

export type SearchSuggestion = {
  text: string;
  normalizedText: string;
  source: "lemma" | "form";
  formSource: "alias" | "conjugation" | null;
  description: string | null;
  lemma: SearchLemma;
  score: number;
  confidence: number;
  sourceQuality: number;
  isManualOverride: boolean;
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
      kind: "ambiguous";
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
