import type { PartOfSpeech } from "@prisma/client";
import type { MatchCardForms } from "@/lib/search/match-card-forms";
import type { SearchMatch, SearchSuggestion } from "@/lib/search/types";

export function cardSuggestion(match: SearchMatch): SearchSuggestion {
  const { matchKind } = match;
  const isForm = matchKind === "alias" || matchKind === "conjugation";
  return {
    lemma: match.lemma,
    text: match.matchedText,
    normalizedText: match.normalizedMatchedText,
    source: isForm ? "form" : matchKind,
    formSource: isForm ? matchKind : null,
    description: match.description,
    score: 1,
  };
}

export function cardMatch(
  text: string,
  partOfSpeech: PartOfSpeech,
  shortDefinition: string,
): SearchMatch {
  return {
    lemma: {
      id: `${text}-${partOfSpeech}`,
      text,
      normalizedText: text,
      language: "PT",
      partOfSpeech,
      slug: `${text}-${partOfSpeech.toLowerCase()}`,
      gender: null,
      shortDefinition,
      contractionParts: [],
    },
    matchKind: "lemma",
    matchedText: text,
    normalizedMatchedText: text,
    description: null,
    morphology: null,
  };
}

export const matchCardFixtures: { match: SearchMatch; forms?: MatchCardForms }[] = [
  {
    match: {
      ...cardMatch("comer", "VERB", "To eat; to consume food."),
      matchKind: "conjugation",
      matchedText: "como",
      normalizedMatchedText: "como",
      description: "eu como",
      morphology: {
        form: "como",
        normalizedForm: "como",
        mood: "indicative",
        tense: "present",
        person: "first",
        number: "singular",
        description: "eu como",
      },
    },
  },
  {
    match: {
      ...cardMatch("casa", "NOUN", "House; a building where someone lives."),
      lemma: {
        ...cardMatch("casa", "NOUN", "House; a building where someone lives.").lemma,
        gender: "FEMININE",
      },
    },
    forms: { feminine: [], plural: ["casas"] },
  },
  {
    match: cardMatch("bonito", "ADJECTIVE", "Beautiful; pleasant to look at."),
    forms: { feminine: ["bonita"], plural: ["bonitos", "bonitas"] },
  },
  { match: cardMatch("ontem", "ADVERB", "Yesterday; on the day before today.") },
  { match: cardMatch("mas", "CONJUNCTION", "But; introduces a contrast.") },
  { match: cardMatch("como", "PREPOSITION", "As; in the role or capacity of.") },
  { match: cardMatch("alguém", "PRONOUN", "Someone; an unspecified person.") },
  { match: cardMatch("olá", "INTERJECTION", "Hello; used to greet someone.") },
  { match: cardMatch("do", "CONTRACTION", "Of the; from the.") },
];
