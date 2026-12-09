import assert from "node:assert/strict";
import { it, mock } from "node:test";
import type { Prisma } from "@prisma/client";
import { rankSuggestions, toSuggestionResponseItem } from "@/lib/search/suggestions";

it("hydrates form candidates with a plural label and the root's first meaning", async () => {
  const lemma = {
    id: "casa", sourceKey: null, text: "casa", normalizedText: "casa",
    language: "PT", partOfSpeech: "NOUN", slug: "casa-noun", gender: "FEMININE",
    contractionParts: [], shortDefinition: "A building intended for dwelling.",
  };
  const aliases = ["casas", "casa", "casinhas"].map(text => ({
    text, normalizedText: text, description: null, source: "form", formSource: "alias",
    formLabel: text === "casas" ? "Plural" : null, lemma,
  }));
  const queryRaw = mock.fn<(sql: Prisma.Sql) => Promise<typeof aliases>>(async () => aliases);
  const globals = globalThis as unknown as { prisma?: unknown };
  const previousPrisma = globals.prisma;
  const previousUrl = process.env.DATABASE_URL;
  globals.prisma = { $queryRaw: queryRaw };
  process.env.DATABASE_URL = "postgresql://unused:unused@127.0.0.1:1/unused";
  try {
    const { prismaSearchDataSource } = await import("@/lib/search/prisma-source");
    const candidates = await prismaSearchDataSource.findSuggestionCandidates("cas", 10, "prefix");
    const responses = rankSuggestions("cas", candidates, 10).map(toSuggestionResponseItem);
    assert.equal(responses.find(item => item.displayText === "casas")?.formLabel, "Plural");
    assert.equal(responses.find(item => item.displayText === "casa")?.formLabel, null);
    assert.equal(responses.find(item => item.displayText === "casinhas")?.formLabel, null);
    assert.ok(responses.every(item => item.shortDefinition === lemma.shortDefinition));
    assert.equal(queryRaw.mock.callCount(), 1);
    assert.match(queryRaw.mock.calls[0].arguments[0].sql, /"formKind" = 'INFLECTION' AND entry.number = 'PLURAL'/);
    assert.ok(queryRaw.mock.calls[0].arguments[0].values.includes("cat"));

    await prismaSearchDataSource.findSuggestionCandidates("c_%as", 10, "substring");
    const substring = queryRaw.mock.calls[1].arguments[0];
    assert.ok(substring.values.includes("%c\\_\\%as%"));
    assert.doesNotMatch(substring.sql, /FROM "Translation"/);
  } finally {
    if (previousPrisma === undefined) delete globals.prisma;
    else globals.prisma = previousPrisma;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});
