import type { SearchAlias } from "@prisma/client";
import type { SearchMatch } from "./types";

export type MatchCardForms = {
  feminine: string[];
  plural: string[];
};

export type MatchCardFormAlias = Pick<
  SearchAlias,
  "lemmaId" | "term" | "formKind" | "gender" | "number"
>;

export async function loadMatchCardForms(
  matches: readonly Pick<SearchMatch, "lemma">[],
  findAliases: (lemmaIds: string[]) => Promise<MatchCardFormAlias[]>,
): Promise<Map<string, MatchCardForms>> {
  const eligibleLemmas = new Map(
    matches
      .filter(
        ({ lemma }) =>
          lemma.partOfSpeech === "NOUN" || lemma.partOfSpeech === "ADJECTIVE",
      )
      .map(({ lemma }) => [lemma.id, lemma]),
  );
  const forms = new Map<string, MatchCardForms>();

  if (eligibleLemmas.size === 0) {
    return forms;
  }

  const aliases = await findAliases([...eligibleLemmas.keys()]);

  for (const alias of aliases) {
    const lemma = eligibleLemmas.get(alias.lemmaId);

    if (!lemma || alias.formKind !== "INFLECTION" || !alias.term.trim()) {
      continue;
    }

    const isPlural = alias.number === "PLURAL" || alias.number === "BOTH";
    const isFeminine =
      lemma.partOfSpeech === "ADJECTIVE" &&
      alias.gender === "FEMININE" &&
      (alias.number === "SINGULAR" || alias.number === "BOTH");

    if (!isPlural && !isFeminine) {
      continue;
    }

    const entry = forms.get(lemma.id) ?? { feminine: [], plural: [] };

    if (isPlural) addUnique(entry.plural, alias.term);
    if (isFeminine) addUnique(entry.feminine, alias.term);

    forms.set(lemma.id, entry);
  }

  return forms;
}

function addUnique(terms: string[], term: string) {
  if (
    !terms.some((existing) => existing.normalize("NFC") === term.normalize("NFC"))
  ) {
    terms.push(term);
  }
}
