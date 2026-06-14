import type {
  ImportSourceAdapter,
  NormalizedLexicalDataset,
} from "../types";
import { parseNormalizedLexicalDataset } from "../validation";

export const manualOverridesSource: ImportSourceAdapter<unknown> = {
  sourceId: "manual-overrides",
  displayName: "Manual overrides",
  plannedInput:
    "Curated normalized JSON for corrections, preferred senses, and product-specific examples.",
  normalize(input) {
    return parseNormalizedLexicalDataset(input);
  },
};

export function createManualOverrideDataset(
  dataset: NormalizedLexicalDataset,
): NormalizedLexicalDataset {
  return parseNormalizedLexicalDataset(dataset);
}

