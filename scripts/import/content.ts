import type { Prisma } from "@prisma/client";
import { normalizeSearchTerm } from "../../lib/search/normalize";
import type { ImportEntry, ImportSense } from "./types";
import { entrySlug } from "./validation";

export const graphInclude = {
  definitions: { include: { translations: true, examples: true } },
  aliases: true, conjugations: true,
} satisfies Prisma.LemmaInclude;
export type StoredEntry = Prisma.LemmaGetPayload<{ include: typeof graphInclude }>;

export function lemmaFields(entry: ImportEntry, slug = entrySlug(entry)) {
  return {
    sourceKey: entry.key, text: entry.text, normalizedText: normalizeSearchTerm(entry.text),
    language: entry.language, partOfSpeech: entry.partOfSpeech, slug,
    gender: entry.gender ?? null, isIrregular: entry.isIrregular ?? null,
    contractionParts: entry.contractionParts ?? [],
    usageLabels: entry.usageLabels ?? [], notes: entry.notes ?? null,
  };
}
export function senseFields(sense: ImportSense) {
  return {
    sourceKey: sense.key, textEn: sense.definitionEn, textPt: sense.definitionPt,
    order: sense.order, usageLabels: sense.usageLabels ?? [], notes: sense.notes ?? null,
  };
}
export function formFields(entry: ImportEntry) {
  return (entry.forms ?? []).map((form) => ({
    term: form.form, normalizedTerm: normalizeSearchTerm(form.form), language: entry.language,
    formKind: form.formKind ?? null, gender: form.gender ?? null,
    number: form.number ?? null, description: form.description ?? null,
  }));
}
export function conjugationFields(entry: ImportEntry) {
  return (entry.conjugations ?? []).map((form) => ({
    form: form.form, normalizedForm: normalizeSearchTerm(form.form), isDefective: form.isDefective ?? false,
    mood: form.mood, tense: form.tense,
    person: form.person ?? null, number: form.number ?? null, usageRegion: form.usageRegion ?? null,
    description: form.description ?? null,
  }));
}
export function translationFields(sense: ImportSense) {
  return sense.translations.map((t) => ({
    text: t.text, normalizedText: normalizeSearchTerm(t.text), language: t.language,
    order: t.order, context: t.context ?? null, usageLabels: t.usageLabels ?? [],
  }));
}
// Sort child collections without deduplicating: repeated identical records count.
export function multiset<T>(rows: T[]): T[] {
  return rows.map((row) => ({ row, key: JSON.stringify(row) }))
    .sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0).map(({ row }) => row);
}
export function expectedContent(entry: ImportEntry, slug = entrySlug(entry)) {
  return {
    lemma: lemmaFields(entry, slug),
    definitions: multiset(entry.senses.map((sense) => ({
      ...senseFields(sense), translations: multiset(translationFields(sense)),
      examples: multiset(sense.examples.map((e) => ({ portuguese: e.portuguese, english: e.english }))),
    }))),
    aliases: multiset(formFields(entry)), conjugations: multiset(conjugationFields(entry)),
  };
}
export function storedContent(row: StoredEntry): ReturnType<typeof expectedContent> {
  return {
    lemma: {
      sourceKey: row.sourceKey!, text: row.text, normalizedText: row.normalizedText,
      language: row.language, partOfSpeech: row.partOfSpeech, slug: row.slug,
      gender: row.gender, isIrregular: row.isIrregular, contractionParts: row.contractionParts,
      usageLabels: row.usageLabels, notes: row.notes,
    },
    definitions: multiset(row.definitions.map((s) => ({
      sourceKey: s.sourceKey!, textEn: s.textEn, textPt: s.textPt,
      order: s.order,
      usageLabels: s.usageLabels, notes: s.notes,
      translations: multiset(s.translations.map((t) => ({
        text: t.text, normalizedText: t.normalizedText, language: t.language,
        order: t.order, context: t.context, usageLabels: t.usageLabels,
      }))),
      examples: multiset(s.examples.map((e) => ({ portuguese: e.portuguese, english: e.english }))),
    }))),
    aliases: multiset(row.aliases.map((f) => ({
      term: f.term, normalizedTerm: f.normalizedTerm, language: f.language,
      formKind: f.formKind, gender: f.gender, number: f.number, description: f.description,
    }))),
    conjugations: multiset(row.conjugations.map((f) => ({
      form: f.form, normalizedForm: f.normalizedForm, isDefective: f.isDefective, mood: f.mood, tense: f.tense,
      person: f.person, number: f.number, usageRegion: f.usageRegion, description: f.description,
    }))),
  };
}
export function entryMatches(entry: ImportEntry, stored: StoredEntry) {
  return JSON.stringify(expectedContent(entry, stored.slug)) === JSON.stringify(storedContent(stored));
}
export function differencePaths(expected: unknown, actual: unknown, path = "content", limit = 10): string[] {
  if (JSON.stringify(expected) === JSON.stringify(actual)) return [];
  if (expected === null || actual === null || typeof expected !== "object" || typeof actual !== "object") return [path];
  if (Array.isArray(expected) && Array.isArray(actual)) {
    if (expected.length !== actual.length) return [`${path}.length`];
    return expected.flatMap((v, i) => differencePaths(v, actual[i], `${path}[${i}]`, limit)).slice(0, limit);
  }
  const a = expected as Record<string, unknown>, b = actual as Record<string, unknown>;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .flatMap((key) => differencePaths(a[key], b[key], `${path}.${key}`, limit)).slice(0, limit);
}
