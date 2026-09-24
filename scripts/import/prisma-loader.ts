import {
  PrismaClient,
  type Language,
  type PartOfSpeech,
  type UsageLabel,
} from "@prisma/client";
import { normalizeSearchTerm } from "../../lib/search/normalize";
import {
  normalizeDedupeText,
  resolveImportQuality,
  shouldReplaceByQuality,
  type QualityFields,
} from "./dedupe";
import type {
  AttributedImportItem,
  ImportCounts,
  NormalizedLexicalDataset,
  SourceAttribution,
} from "./types";

type ImportOptions = {
  replaceSource?: boolean;
};

type LemmaIdentity = {
  text: string;
  language: Language;
  partOfSpeech: PartOfSpeech;
};

type ExistingQualityRow = QualityFields & {
  id: string;
};

const emptyCounts = (): ImportCounts => ({
  lemmas: 0,
  senses: 0,
  forms: 0,
  translations: 0,
  examples: 0,
  conjugations: 0,
});

function mergeUsageLabels(
  labels: UsageLabel[] | undefined,
  legacyRegion: "BRAZIL" | "PORTUGAL" | undefined,
): UsageLabel[] {
  return [
    ...new Set([...(labels ?? []), ...(legacyRegion ? [legacyRegion] : [])]),
  ];
}

export async function importNormalizedLexicalDataset(
  prisma: PrismaClient,
  dataset: NormalizedLexicalDataset,
  options: ImportOptions = {},
) {
  const counts = emptyCounts();

  if (options.replaceSource) {
    await deleteDataFromSource(prisma, dataset.source.sourceId);
  }

  const lemmaByKey = new Map<string, { id: string }>();

  for (const lexeme of dataset.lexemes) {
    const existingLemma = await prisma.lemma.findFirst({
      where: {
        normalizedText: normalizeSearchTerm(lexeme.text),
        language: lexeme.language,
        partOfSpeech: lexeme.partOfSpeech,
      },
      select: {
        id: true,
        slug: true,
        confidence: true,
        sourceQuality: true,
        isManualOverride: true,
      },
    });

    const slug =
      existingLemma?.slug ??
      (await createUniqueSlug(prisma, {
        text: lexeme.text,
        language: lexeme.language,
        partOfSpeech: lexeme.partOfSpeech,
      }));

    const incomingFields = {
      text: lexeme.text,
      normalizedText: normalizeSearchTerm(lexeme.text),
      language: lexeme.language,
      partOfSpeech: lexeme.partOfSpeech,
      slug,
      gender: lexeme.gender,
      isIrregular: lexeme.isIrregular,
      notes: lexeme.notes,
      ...sourceFields(dataset.source, lexeme),
    };
    const lemma =
      existingLemma &&
      !shouldReplaceByQuality(existingLemma, incomingFields)
        ? existingLemma
        : existingLemma
          ? await prisma.lemma.update({
              where: { id: existingLemma.id },
              data: incomingFields,
              select: { id: true },
            })
          : await prisma.lemma.create({
              data: incomingFields,
              select: { id: true },
            });

    lemmaByKey.set(lexeme.key, lemma);
    counts.lemmas += 1;
  }

  for (const lexeme of dataset.lexemes) {
    const lemma = lemmaByKey.get(lexeme.key);

    if (!lemma) {
      throw new Error(`Missing imported lemma for key ${lexeme.key}.`);
    }

    for (const form of lexeme.forms ?? []) {
      await upsertByQuality({
        findExisting: () =>
          prisma.searchAlias.findFirst({
            where: {
              lemmaId: lemma.id,
              normalizedTerm: normalizeSearchTerm(form.form),
              language: lexeme.language,
            },
            select: qualitySelect,
          }),
        create: () =>
          prisma.searchAlias.create({
            data: {
              term: form.form,
              normalizedTerm: normalizeSearchTerm(form.form),
              language: lexeme.language,
              description: form.description,
              lemmaId: lemma.id,
              ...sourceFields(dataset.source, form),
            },
            select: { id: true },
          }),
        update: (id) =>
          prisma.searchAlias.update({
            where: { id },
            data: {
              term: form.form,
              normalizedTerm: normalizeSearchTerm(form.form),
              description: form.description,
              ...sourceFields(dataset.source, form),
            },
            select: { id: true },
          }),
        incoming: sourceFields(dataset.source, form),
      });
      counts.forms += 1;
    }

    for (const conjugation of lexeme.conjugations ?? []) {
      const mood = normalizeDedupeText(conjugation.mood);
      const tense = normalizeDedupeText(conjugation.tense);
      const person = conjugation.person
        ? normalizeDedupeText(conjugation.person)
        : null;
      const number = conjugation.number
        ? normalizeDedupeText(conjugation.number)
        : null;

      await upsertByQuality({
        findExisting: () =>
          prisma.conjugationForm.findFirst({
            where: {
              lemmaId: lemma.id,
              normalizedForm: normalizeSearchTerm(conjugation.form),
              mood,
              tense,
              person,
              number,
            },
            select: qualitySelect,
          }),
        create: () =>
          prisma.conjugationForm.create({
            data: {
              lemmaId: lemma.id,
              form: conjugation.form,
              normalizedForm: normalizeSearchTerm(conjugation.form),
              mood,
              tense,
              person,
              number,
              description: conjugation.description,
              ...sourceFields(dataset.source, conjugation),
            },
            select: { id: true },
          }),
        update: (id) =>
          prisma.conjugationForm.update({
            where: { id },
            data: {
              form: conjugation.form,
              normalizedForm: normalizeSearchTerm(conjugation.form),
              mood,
              tense,
              person,
              number,
              description: conjugation.description,
              ...sourceFields(dataset.source, conjugation),
            },
            select: { id: true },
          }),
        incoming: sourceFields(dataset.source, conjugation),
      });
      counts.conjugations += 1;
    }

    for (const sense of lexeme.senses ?? []) {
      const definition = await upsertDefinition(prisma, {
        lemmaId: lemma.id,
        textEn: sense.definitionEn,
        textPt: sense.definitionPt,
        order: sense.order ?? 0,
        usageLabels: mergeUsageLabels(
          sense.usageLabels,
          sense.usageRegion ?? lexeme.usageRegion,
        ),
        source: dataset.source,
        item: sense,
      });
      counts.senses += 1;

      for (const example of sense.examples ?? []) {
        await upsertExample(prisma, {
          definitionId: definition.id,
          translationId: null,
          portuguese: example.portuguese,
          english: example.english,
          source: dataset.source,
          item: example,
        });
        counts.examples += 1;
      }

      for (const [translationIndex, translation] of (
        sense.translations ?? []
      ).entries()) {
        const targetLemma = translation.targetLexemeKey
          ? lemmaByKey.get(translation.targetLexemeKey)
          : undefined;

        if (translation.targetLexemeKey && !targetLemma) {
          throw new Error(
            `Translation target ${translation.targetLexemeKey} was not found.`,
          );
        }

        const createdTranslation = await upsertTranslation(prisma, {
          sourceLemmaId: lemma.id,
          definitionId: definition.id,
          targetLemmaId: targetLemma?.id,
          text: translation.text,
          language: translation.language,
          context: translation.context,
          order: translation.order ?? translationIndex + 1,
          usageLabels: mergeUsageLabels(
            translation.usageLabels,
            translation.usageRegion,
          ),
          source: dataset.source,
          item: translation,
        });
        counts.translations += 1;

        for (const example of translation.examples ?? []) {
          await upsertExample(prisma, {
            definitionId: definition.id,
            translationId: createdTranslation.id,
            portuguese: example.portuguese,
            english: example.english,
            source: dataset.source,
            item: example,
          });
          counts.examples += 1;
        }
      }
    }
  }

  return counts;
}

const qualitySelect = {
  id: true,
  confidence: true,
  sourceQuality: true,
  isManualOverride: true,
} as const;

async function upsertDefinition(
  prisma: PrismaClient,
  {
    lemmaId,
    textEn,
    textPt,
    order,
    usageLabels,
    source,
    item,
  }: {
    lemmaId: string;
    textEn: string;
    textPt: string;
    order: number;
    usageLabels: UsageLabel[];
    source: SourceAttribution;
    item: AttributedImportItem;
  },
) {
  const normalizedTextEn = normalizeDedupeText(textEn);
  const existingDefinitions = await prisma.definition.findMany({
    where: { lemmaId },
    select: {
      textEn: true,
      textPt: true,
      ...qualitySelect,
    },
  });
  const existing = existingDefinitions.find(
    (definition) =>
      normalizeDedupeText(definition.textEn) === normalizedTextEn,
  );
  const incoming = sourceFields(source, item);

  if (existing) {
    if (shouldReplaceByQuality(existing, incoming)) {
      return prisma.definition.update({
        where: { id: existing.id },
        data: {
          textEn,
          textPt,
          order,
          usageLabels,
          ...incoming,
        },
        select: { id: true },
      });
    }

    if (!existing.textPt) {
      return prisma.definition.update({
        where: { id: existing.id },
        data: { textPt },
        select: { id: true },
      });
    }

    return { id: existing.id };
  }

  return prisma.definition.create({
    data: {
      lemmaId,
      textEn,
      textPt,
      order,
      usageLabels,
      ...incoming,
    },
    select: { id: true },
  });
}

async function upsertTranslation(
  prisma: PrismaClient,
  {
    sourceLemmaId,
    definitionId,
    targetLemmaId,
    text,
    language,
    context,
    order,
    usageLabels,
    source,
    item,
  }: {
    sourceLemmaId: string;
    definitionId: string;
    targetLemmaId?: string;
    text: string;
    language: Language;
    context?: string;
    order: number;
    usageLabels: UsageLabel[];
    source: SourceAttribution;
    item: AttributedImportItem;
  },
) {
  return upsertByQuality({
    findExisting: () =>
      prisma.translation.findFirst({
        where: {
          sourceLemmaId,
          definitionId,
          normalizedText: normalizeSearchTerm(text),
          language,
        },
        select: qualitySelect,
      }),
    create: () =>
      prisma.translation.create({
        data: {
          sourceLemmaId,
          definitionId,
          targetLemmaId,
          text,
          normalizedText: normalizeSearchTerm(text),
          language,
          context,
          order,
          usageLabels,
          ...sourceFields(source, item),
        },
        select: { id: true },
      }),
    update: (id) =>
      prisma.translation.update({
        where: { id },
        data: {
          targetLemmaId,
          text,
          normalizedText: normalizeSearchTerm(text),
          language,
          context,
          order,
          usageLabels,
          ...sourceFields(source, item),
        },
        select: { id: true },
      }),
    incoming: sourceFields(source, item),
  });
}

async function upsertExample(
  prisma: PrismaClient,
  {
    definitionId,
    translationId,
    portuguese,
    english,
    source,
    item,
  }: {
    definitionId: string;
    translationId: string | null;
    portuguese: string;
    english: string;
    source: SourceAttribution;
    item: AttributedImportItem;
  },
) {
  const normalizedPortuguese = normalizeSearchTerm(portuguese);
  const normalizedEnglish = normalizeSearchTerm(english);

  return upsertByQuality({
    findExisting: () =>
      prisma.exampleSentence.findFirst({
        where: {
          definitionId,
          translationId,
          normalizedPortuguese,
          normalizedEnglish,
        },
        select: qualitySelect,
      }),
    create: () =>
      prisma.exampleSentence.create({
        data: {
          portuguese,
          normalizedPortuguese,
          english,
          normalizedEnglish,
          definitionId,
          translationId,
          ...sourceFields(source, item),
        },
        select: { id: true },
      }),
    update: (id) =>
      prisma.exampleSentence.update({
        where: { id },
        data: {
          portuguese,
          normalizedPortuguese,
          english,
          normalizedEnglish,
          ...sourceFields(source, item),
        },
        select: { id: true },
      }),
    incoming: sourceFields(source, item),
  });
}

async function upsertByQuality({
  findExisting,
  create,
  update,
  incoming,
}: {
  findExisting: () => Promise<ExistingQualityRow | null>;
  create: () => Promise<{ id: string }>;
  update: (id: string) => Promise<{ id: string }>;
  incoming: QualityFields;
}) {
  const existing = await findExisting();

  if (!existing) {
    return create();
  }

  if (!shouldReplaceByQuality(existing, incoming)) {
    return { id: existing.id };
  }

  return update(existing.id);
}

async function deleteDataFromSource(prisma: PrismaClient, source: string) {
  await prisma.exampleSentence.deleteMany({ where: { source } });
  await prisma.translation.deleteMany({ where: { source } });
  await prisma.definition.deleteMany({ where: { source } });
  await prisma.searchAlias.deleteMany({ where: { source } });
  await prisma.conjugationForm.deleteMany({ where: { source } });
  await prisma.lemma.deleteMany({ where: { source } });
}

async function createUniqueSlug(
  prisma: PrismaClient,
  identity: LemmaIdentity,
) {
  const baseSlug = slugify(identity.text, identity.partOfSpeech);
  let slug = baseSlug;
  let suffix = 2;

  while (
    await prisma.lemma.findUnique({
      where: {
        language_slug: {
          language: identity.language,
          slug,
        },
      },
      select: { id: true },
    })
  ) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  return slug;
}

function slugify(text: string, partOfSpeech: PartOfSpeech) {
  const normalized = normalizeSearchTerm(text).replace(/[^a-z0-9]+/g, "-");

  return `${normalized}-${partOfSpeech.toLocaleLowerCase()}`;
}

function sourceFields(
  source: SourceAttribution,
  item: AttributedImportItem = {},
) {
  return {
    source: item.source ?? source.sourceId,
    attribution: item.attribution ?? source.attribution,
    ...resolveImportQuality(source, item),
  };
}
