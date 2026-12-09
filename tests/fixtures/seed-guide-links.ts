import "dotenv/config";
import { COMMON_IRREGULAR_VERBS } from "@/lib/grammar/irregular-verbs";
import { prisma } from "@/lib/prisma";
import { normalizeSearchTerm } from "@/lib/search/normalize";

const presentForms: Record<string, string> = {
  dar: "dou", dizer: "digo", dormir: "durmo", estar: "estou", fazer: "faço", haver: "há",
  ir: "vou", ouvir: "ouço", pedir: "peço", poder: "posso", "pôr": "ponho", querer: "quer",
  saber: "sei", seguir: "sigo", sentir: "sinto", ser: "sou", ter: "tenho", trazer: "trago",
  ver: "vejo", vir: "venho",
};

async function seedGuideLinkFixtures() {
  const lemmas = COMMON_IRREGULAR_VERBS.map(({ text, slug }) => ({
    id: `e2e-irregular-verb:${slug}`,
    text,
    slug,
    normalizedText: normalizeSearchTerm(text),
    language: "PT" as const,
    partOfSpeech: "VERB" as const,
    isIrregular: true,
  }));

  await prisma.$transaction(async (tx) => {
    // Existing starter or dictionary entries retain their original IDs and forms.
    await tx.lemma.createMany({ data: lemmas, skipDuplicates: true });
    const fixtures = await tx.lemma.findMany({
      where: { id: { in: lemmas.map(({ id }) => id) } },
      select: { id: true, text: true },
    });
    await tx.conjugationForm.createMany({
      data: fixtures.map(({ id, text }) => {
        const form = presentForms[text];
        if (!form) throw new Error(`Missing present-tense fixture for ${text}`);
        return {
          id: `${id}:present`,
          lemmaId: id,
          form,
          normalizedForm: normalizeSearchTerm(form),
          mood: "indicative",
          tense: "present",
          person: text === "haver" || text === "querer" ? "third" : "first",
          number: "singular",
        };
      }),
      skipDuplicates: true,
    });

    const house = await tx.lemma.findUniqueOrThrow({
      where: { language_slug: { language: "PT", slug: "casa-noun" } },
      select: { id: true },
    });
    await tx.searchAlias.createMany({
      data: [
        { term: "casinha", formKind: "DIMINUTIVE" as const, gender: "FEMININE" as const },
        { term: "casarão", formKind: "AUGMENTATIVE" as const, gender: "MASCULINE" as const },
      ].map((alias) => ({
        ...alias,
        id: `e2e-house-form:${alias.term}`,
        lemmaId: house.id,
        normalizedTerm: normalizeSearchTerm(alias.term),
        language: "PT" as const,
        number: "SINGULAR" as const,
      })),
      skipDuplicates: true,
    });
  });
}

seedGuideLinkFixtures()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Could not seed guide link fixtures.");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
