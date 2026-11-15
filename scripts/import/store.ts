import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import {
  conjugationFields, entryMatches, formFields, lemmaFields,
  senseFields, translationFields, type StoredEntry,
} from "./content";
import type { ImportEntry } from "./types";
import { entrySlug } from "./validation";

type Database = PrismaClient | Prisma.TransactionClient;
function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row)) ?? [];
    group.push(row); groups.set(key(row), group);
  }
  return groups;
}
export async function readGraphs(db: Database, entries: ImportEntry[]): Promise<StoredEntry[]> {
  // Prisma's nested includes can dispatch concurrent queries on a transaction's
  // single pg connection. Read each collection sequentially instead.
  const lemmas = await db.lemma.findMany({ where: { sourceKey: { in: entries.map((e) => e.key) } } });
  if (!lemmas.length) return [];
  const lemmaIds = lemmas.map((row) => row.id);
  const definitions = await db.definition.findMany({ where: { lemmaId: { in: lemmaIds } } });
  const definitionIds = definitions.map((row) => row.id);
  const translations = await db.translation.findMany({ where: { definitionId: { in: definitionIds } } });
  const examples = await db.exampleSentence.findMany({ where: { definitionId: { in: definitionIds } } });
  const aliases = await db.searchAlias.findMany({ where: { lemmaId: { in: lemmaIds } } });
  const conjugations = await db.conjugationForm.findMany({ where: { lemmaId: { in: lemmaIds } } });
  const translationsBySense = groupBy(translations, (row) => row.definitionId);
  const examplesBySense = groupBy(examples, (row) => row.definitionId);
  const definitionsByLemma = groupBy(definitions.map((row) => ({
    ...row, translations: translationsBySense.get(row.id) ?? [], examples: examplesBySense.get(row.id) ?? [],
  })), (row) => row.lemmaId);
  const aliasesByLemma = groupBy(aliases, (row) => row.lemmaId);
  const conjugationsByLemma = groupBy(conjugations, (row) => row.lemmaId);
  return lemmas.map((row) => ({
    ...row, definitions: definitionsByLemma.get(row.id) ?? [],
    aliases: aliasesByLemma.get(row.id) ?? [], conjugations: conjugationsByLemma.get(row.id) ?? [],
  }));
}
export async function checkOwnership(db: Database, entries: ImportEntry[], existing: StoredEntry[]) {
  const byKey = new Map(existing.map((r) => [r.sourceKey, r]));
  const owners = await db.lemma.findMany({
    where: { OR: entries.map((e) => ({ language: e.language, slug: byKey.get(e.key)?.slug ?? entrySlug(e) })) },
    select: { sourceKey: true, language: true, slug: true },
  });
  for (const entry of entries) {
    const row = byKey.get(entry.key);
    if (row && row.language !== entry.language) throw new Error(`${entry.key}: source key has a different database language`);
    const slug = row?.slug ?? entrySlug(entry);
    const collision = owners.find((r) => r.language === entry.language && r.slug === slug && r.sourceKey !== entry.key);
    if (collision) throw new Error(`${entry.key}: slug ${slug} belongs to ${collision.sourceKey ?? "an unassigned existing lemma"}; no merge performed`);
  }
  const senseOwners = new Map(entries.flatMap((entry) => entry.senses.map((sense) => [sense.key, entry.key] as const)));
  const definitions = await db.definition.findMany({
    where: { sourceKey: { in: [...senseOwners.keys()] } },
    select: { sourceKey: true, lemmaId: true },
  });
  const definitionLemmas = definitions.length ? await db.lemma.findMany({
    where: { id: { in: [...new Set(definitions.map((row) => row.lemmaId))] } },
    select: { id: true, sourceKey: true },
  }) : [];
  const definitionLemmaKeys = new Map(definitionLemmas.map((row) => [row.id, row.sourceKey]));
  for (const row of definitions) {
    if (definitionLemmaKeys.get(row.lemmaId) !== senseOwners.get(row.sourceKey!)) {
      throw new Error(`${row.sourceKey}: sense key belongs to another database lemma`);
    }
  }
}
async function insertChunks<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += 1000) await insert(rows.slice(i, i + 1000));
}
export type BatchResult = { inserted: number; unchanged: number; updated: number };
export async function writeBatch(
  prisma: PrismaClient, entries: ImportEntry[], update: boolean, assertLock: () => void,
): Promise<BatchResult> {
  return prisma.$transaction(async (tx) => {
    assertLock();
    const existing = await readGraphs(tx, entries);
    await checkOwnership(tx, entries, existing);
    const byKey = new Map(existing.map((row) => [row.sourceKey, row]));
    const changed = entries.filter((e) => byKey.has(e.key) && !entryMatches(e, byKey.get(e.key)!));
    if (changed.length && !update) throw new Error(`${changed[0].key}: existing content differs; use --update explicitly`);
    const pending = entries.filter((e) => !byKey.has(e.key) || changed.includes(e));
    const newEntries = pending.filter((e) => !byKey.has(e.key));
    const ids = new Map(pending.map((e) => [e.key, byKey.get(e.key)?.id ?? randomUUID()]));
    await insertChunks(newEntries.map((e) => ({ id: ids.get(e.key)!, ...lemmaFields(e) })), (data) => tx.lemma.createMany({ data }));
    for (const entry of changed) {
      await tx.lemma.update({ where: { id: ids.get(entry.key)! }, data: lemmaFields(entry, byKey.get(entry.key)!.slug) });
    }

    const updatedIds = changed.map((e) => ids.get(e.key)!);
    if (updatedIds.length) {
      // --update explicitly owns the dictionary graph under these source-keyed lemmas.
      // Lemma rows are retained, preserving images and incoming translation links.
      await tx.searchAlias.deleteMany({ where: { lemmaId: { in: updatedIds } } });
      await tx.conjugationForm.deleteMany({ where: { lemmaId: { in: updatedIds } } });
      const senseIds = existing.filter((r) => updatedIds.includes(r.id)).flatMap((r) => r.definitions.map((s) => s.id));
      await tx.translation.deleteMany({ where: { definitionId: { in: senseIds } } });
      await tx.exampleSentence.deleteMany({ where: { definitionId: { in: senseIds } } });
      const retainedKeys = changed.flatMap((e) => e.senses.map((s) => s.key));
      await tx.definition.deleteMany({ where: {
        lemmaId: { in: updatedIds }, OR: [{ sourceKey: null }, { sourceKey: { notIn: retainedKeys } }],
      } });
    }
    const oldSenses = new Map(existing.flatMap((r) => r.definitions.map((s) => [s.sourceKey, s] as const)));
    const definitions: Prisma.DefinitionCreateManyInput[] = [];
    const translations: Prisma.TranslationCreateManyInput[] = [];
    const examples: Prisma.ExampleSentenceCreateManyInput[] = [];
    const aliases: Prisma.SearchAliasCreateManyInput[] = [];
    const conjugations: Prisma.ConjugationFormCreateManyInput[] = [];
    for (const entry of pending) {
      const lemmaId = ids.get(entry.key)!;
      aliases.push(...formFields(entry).map((f) => ({ ...f, lemmaId })));
      conjugations.push(...conjugationFields(entry).map((f) => ({ ...f, lemmaId })));
      for (const sense of entry.senses) {
        const old = oldSenses.get(sense.key);
        const definitionId = old?.id ?? randomUUID();
        if (old) await tx.definition.update({ where: { id: old.id }, data: senseFields(sense) });
        else definitions.push({ id: definitionId, lemmaId, ...senseFields(sense) });
        translations.push(...translationFields(sense).map((t) => ({ ...t, definitionId })));
        examples.push(...sense.examples.map((e) => ({ ...e, definitionId })));
      }
    }
    await insertChunks(definitions, (data) => tx.definition.createMany({ data }));
    await insertChunks(translations, (data) => tx.translation.createMany({ data }));
    await insertChunks(examples, (data) => tx.exampleSentence.createMany({ data }));
    await insertChunks(aliases, (data) => tx.searchAlias.createMany({ data }));
    await insertChunks(conjugations, (data) => tx.conjugationForm.createMany({ data }));
    assertLock();
    return { inserted: newEntries.length, updated: changed.length, unchanged: entries.length - pending.length };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 30_000, timeout: 120_000 });
}
