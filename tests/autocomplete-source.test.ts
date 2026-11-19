import assert from "node:assert/strict";
import { it, mock } from "node:test";
import type { Prisma } from "@prisma/client";
import { rankSuggestions, toSuggestionResponseItem } from "@/lib/search/suggestions";

it("labels only verified plural inflections and carries the root's first meaning", async () => {
  const lemma = {
    id: "casa", sourceKey: null, text: "casa", normalizedText: "casa",
    language: "PT", partOfSpeech: "NOUN", slug: "casa-noun", gender: "FEMININE",
    contractionParts: [], definitions: [{ textEn: "A building intended for dwelling." }],
  };
  const aliases = [
    { term: "casas", normalizedTerm: "casas", description: null, formKind: "INFLECTION", number: "PLURAL", lemma },
    { term: "casa", normalizedTerm: "casa", description: null, formKind: "INFLECTION", number: "BOTH", lemma },
    { term: "casinhas", normalizedTerm: "casinhas", description: null, formKind: "DIMINUTIVE", number: "PLURAL", lemma },
  ];
  const findAliases = mock.fn<(args: Prisma.SearchAliasFindManyArgs) => Promise<typeof aliases>>(async () => aliases);
  const globals = globalThis as unknown as { prisma?: unknown };
  const previousPrisma = globals.prisma;
  const previousUrl = process.env.DATABASE_URL;
  globals.prisma = {
    lemma: { findMany: async () => [] },
    searchAlias: { findMany: findAliases },
    conjugationForm: { findMany: async () => [] },
    translation: { findMany: async () => [] },
  };
  process.env.DATABASE_URL = "postgresql://unused:unused@127.0.0.1:1/unused";
  try {
    const { prismaSearchDataSource } = await import("@/lib/search/prisma-source");
    const candidates = await prismaSearchDataSource.findSuggestionCandidates("cas", 10);
    const responses = rankSuggestions("cas", candidates, 10).map(toSuggestionResponseItem);
    assert.equal(responses.find(item => item.displayText === "casas")?.formLabel, "Plural");
    assert.equal(responses.find(item => item.displayText === "casa")?.formLabel, null);
    assert.equal(responses.find(item => item.displayText === "casinhas")?.formLabel, null);
    assert.ok(responses.every(item => item.shortDefinition === lemma.definitions[0].textEn));
    assert.equal(findAliases.mock.calls[0].arguments[0].select?.formKind, true);
    assert.equal(findAliases.mock.calls[0].arguments[0].select?.number, true);
  } finally {
    if (previousPrisma === undefined) delete globals.prisma;
    else globals.prisma = previousPrisma;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});
