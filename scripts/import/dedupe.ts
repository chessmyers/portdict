import type { Language, PartOfSpeech } from "@prisma/client";
import { normalizeSearchTerm } from "../../lib/search/normalize";
import type { AttributedImportItem, SourceAttribution } from "./types";

export const DEFAULT_CONFIDENCE = 50;
export const DEFAULT_SOURCE_QUALITY = 50;
export const MANUAL_OVERRIDE_CONFIDENCE = 100;
export const MANUAL_OVERRIDE_SOURCE_QUALITY = 100;

export type QualityFields = {
  confidence?: number | null;
  sourceQuality?: number | null;
  isManualOverride?: boolean | null;
};

export type ResolvedQuality = {
  confidence: number;
  sourceQuality: number;
  isManualOverride: boolean;
};

export function normalizeDedupeText(value: string) {
  return normalizeSearchTerm(value);
}

export function resolveImportQuality(
  source: SourceAttribution,
  item: AttributedImportItem = {},
): ResolvedQuality {
  const isManualOverride =
    item.isManualOverride ??
    source.isManualOverride ??
    source.sourceId === "manual-overrides";
  const defaultConfidence = isManualOverride
    ? MANUAL_OVERRIDE_CONFIDENCE
    : DEFAULT_CONFIDENCE;
  const defaultSourceQuality = isManualOverride
    ? MANUAL_OVERRIDE_SOURCE_QUALITY
    : DEFAULT_SOURCE_QUALITY;

  return {
    confidence: normalizeQualityScore(
      item.confidence ?? source.confidence,
      defaultConfidence,
    ),
    sourceQuality: normalizeQualityScore(
      item.sourceQuality ?? source.sourceQuality,
      defaultSourceQuality,
    ),
    isManualOverride,
  };
}

export function qualityScore(quality: QualityFields) {
  const manualWeight = quality.isManualOverride ? 10_000 : 0;

  return (
    manualWeight +
    normalizeQualityScore(quality.confidence, DEFAULT_CONFIDENCE) * 100 +
    normalizeQualityScore(quality.sourceQuality, DEFAULT_SOURCE_QUALITY)
  );
}

export function shouldReplaceByQuality(
  existing: QualityFields,
  incoming: QualityFields,
) {
  return qualityScore(incoming) >= qualityScore(existing);
}

export function lexemeDedupeKey({
  text,
  language,
  partOfSpeech,
}: {
  text: string;
  language: Language;
  partOfSpeech: PartOfSpeech;
}) {
  return [
    language,
    partOfSpeech,
    normalizeDedupeText(text),
  ].join(":");
}

export function inflectedFormDedupeKey({
  lemmaId,
  form,
  language,
}: {
  lemmaId: string;
  form: string;
  language: Language;
}) {
  return [lemmaId, language, normalizeDedupeText(form)].join(":");
}

export function conjugationDedupeKey({
  lemmaId,
  form,
  mood,
  tense,
  person,
  number,
}: {
  lemmaId: string;
  form: string;
  mood: string;
  tense: string;
  person?: string | null;
  number?: string | null;
}) {
  return [
    lemmaId,
    normalizeDedupeText(form),
    normalizeDedupeText(mood),
    normalizeDedupeText(tense),
    normalizeOptionalValue(person),
    normalizeOptionalValue(number),
  ].join(":");
}

export function translationDedupeKey({
  sourceLemmaId,
  definitionId,
  text,
  language,
}: {
  sourceLemmaId: string;
  definitionId?: string | null;
  text: string;
  language: Language;
}) {
  return [
    sourceLemmaId,
    definitionId ?? "",
    language,
    normalizeDedupeText(text),
  ].join(":");
}

export function exampleDedupeKey({
  definitionId,
  translationId,
  portuguese,
  english,
}: {
  definitionId?: string | null;
  translationId?: string | null;
  portuguese: string;
  english: string;
}) {
  return [
    definitionId ?? "",
    translationId ?? "",
    normalizeDedupeText(portuguese),
    normalizeDedupeText(english),
  ].join(":");
}

function normalizeQualityScore(
  value: number | null | undefined,
  fallback: number,
) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(Math.max(Math.trunc(value), 0), 100);
}

function normalizeOptionalValue(value: string | null | undefined) {
  return value ? normalizeDedupeText(value) : "";
}
