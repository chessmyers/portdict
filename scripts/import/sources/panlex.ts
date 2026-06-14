import type { ImportSourceAdapter, NormalizedLexicalDataset } from "../types";

export type PanLexTranslationRow = Record<string, unknown>;

export const panlexSource: ImportSourceAdapter<PanLexTranslationRow[]> = {
  sourceId: "panlex",
  displayName: "PanLex",
  plannedInput:
    "PanLex translation rows narrowed to English-Portuguese expression pairs.",
  normalize() {
    throw new Error(
      "PanLex normalization is planned but not implemented. Convert translation rows into normalized lexemes and translation edges before loading.",
    );
  },
};

export function createPanLexDataset(
  dataset: NormalizedLexicalDataset,
): NormalizedLexicalDataset {
  return dataset;
}

