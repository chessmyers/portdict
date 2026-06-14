import type { ImportSourceAdapter, NormalizedLexicalDataset } from "../types";

export type TatoebaSentencePair = Record<string, unknown>;

export const tatoebaSource: ImportSourceAdapter<TatoebaSentencePair[]> = {
  sourceId: "tatoeba",
  displayName: "Tatoeba",
  plannedInput:
    "Sentence and link exports reduced to vetted Portuguese-English example pairs.",
  normalize() {
    throw new Error(
      "Tatoeba normalization is planned but not implemented. Attach vetted example pairs to normalized senses or translations before loading.",
    );
  },
};

export function createTatoebaExampleDataset(
  dataset: NormalizedLexicalDataset,
): NormalizedLexicalDataset {
  return dataset;
}

