import { PrismaClient, type Language, type PartOfSpeech } from "@prisma/client";
import { normalizeSearchTerm } from "../../lib/search/normalize";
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

const emptyCounts = (): ImportCounts => ({
  lemmas: 0,
  senses: 0,
  forms: 0,
  translations: 0,
  examples: 0,
  conjugations: 0,
});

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
    const existingLemma = await prisma.lemma.findUnique({
      where: {
        text_language_partOfSpeech: {
          text: lexeme.text,
          language: lexeme.language,
          partOfSpeech: lexeme.partOfSpeech,
        },
      },
      select: {
        id: true,
        slug: true,
      },
    });

    const slug =
      existingLemma?.slug ??
      (await createUniqueSlug(prisma, {
        text: lexeme.text,
        language: lexeme.language,
        partOfSpeech: lexeme.partOfSpeech,
      }));

    const lemma = await prisma.lemma.upsert({
      where: {
        text_language_partOfSpeech: {
          text: lexeme.text,
          language: lexeme.language,
          partOfSpeech: lexeme.partOfSpeech,
        },
      },
      create: {
        text: lexeme.text,
        normalizedText: normalizeSearchTerm(lexeme.text),
        language: lexeme.language,
        partOfSpeech: lexeme.partOfSpeech,
        slug,
        gender: lexeme.gender,
        notes: lexeme.notes,
        ...sourceFields(dataset.source, lexeme),
      },
      update: {
        normalizedText: normalizeSearchTerm(lexeme.text),
        gender: lexeme.gender,
        notes: lexeme.notes,
        ...sourceFields(dataset.source, lexeme),
      },
      select: {
        id: true,
      },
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
      await prisma.searchAlias.create({
        data: {
          term: form.form,
          normalizedTerm: normalizeSearchTerm(form.form),
          language: lexeme.language,
          description: form.description,
          lemmaId: lemma.id,
          ...sourceFields(dataset.source, form),
        },
      });
      counts.forms += 1;
    }

    for (const conjugation of lexeme.conjugations ?? []) {
      await prisma.conjugationForm.create({
        data: {
          lemmaId: lemma.id,
          form: conjugation.form,
          normalizedForm: normalizeSearchTerm(conjugation.form),
          mood: conjugation.mood,
          tense: conjugation.tense,
          person: conjugation.person,
          number: conjugation.number,
          description: conjugation.description,
          ...sourceFields(dataset.source, conjugation),
        },
      });
      counts.conjugations += 1;
    }

    for (const sense of lexeme.senses ?? []) {
      const definition = await prisma.definition.create({
        data: {
          lemmaId: lemma.id,
          text: sense.definition,
          order: sense.order ?? 0,
          ...sourceFields(dataset.source, sense),
        },
        select: {
          id: true,
        },
      });
      counts.senses += 1;

      for (const example of sense.examples ?? []) {
        await prisma.exampleSentence.create({
          data: {
            portuguese: example.portuguese,
            english: example.english,
            definitionId: definition.id,
            ...sourceFields(dataset.source, example),
          },
        });
        counts.examples += 1;
      }

      for (const translation of sense.translations ?? []) {
        const targetLemma = translation.targetLexemeKey
          ? lemmaByKey.get(translation.targetLexemeKey)
          : undefined;

        if (translation.targetLexemeKey && !targetLemma) {
          throw new Error(
            `Translation target ${translation.targetLexemeKey} was not found.`,
          );
        }

        const createdTranslation = await prisma.translation.create({
          data: {
            sourceLemmaId: lemma.id,
            definitionId: definition.id,
            targetLemmaId: targetLemma?.id,
            text: translation.text,
            normalizedText: normalizeSearchTerm(translation.text),
            language: translation.language,
            context: translation.context,
            ...sourceFields(dataset.source, translation),
          },
          select: {
            id: true,
          },
        });
        counts.translations += 1;

        for (const example of translation.examples ?? []) {
          await prisma.exampleSentence.create({
            data: {
              portuguese: example.portuguese,
              english: example.english,
              definitionId: definition.id,
              translationId: createdTranslation.id,
              ...sourceFields(dataset.source, example),
            },
          });
          counts.examples += 1;
        }
      }
    }
  }

  return counts;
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
  };
}

