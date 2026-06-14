import type { ImportSourceAdapter, NormalizedLexicalDataset } from "../types";

export type WiktextractEntry = Record<string, unknown>;

export const wiktionaryWiktextractSource: ImportSourceAdapter<
  WiktextractEntry[]
> = {
  sourceId: "wiktionary-wiktextract",
  displayName: "Wiktionary via Wiktextract",
  plannedInput:
    "Wiktextract JSONL entries filtered to English and Portuguese lemmas.",
  normalize() {
    throw new Error(
      "Wiktextract normalization is planned but not implemented. Map raw entries into the normalized lexical dataset before loading.",
    );
  },
};

export function createWiktionaryDataset(
  dataset: NormalizedLexicalDataset,
): NormalizedLexicalDataset {
  return dataset;
}

