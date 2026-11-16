import assert from "node:assert/strict";
import { before, it, mock } from "node:test";
import type { Prisma } from "@prisma/client";
import type { SearchLemma } from "@/lib/search/types";

const base: SearchLemma = {
  id: "pelo-contraction", text: "pelo", normalizedText: "pelo", language: "PT",
  partOfSpeech: "CONTRACTION", slug: "pelo-contraction", gender: null,
  shortDefinition: "Historical contraction.", contractionParts: ["por", "o"],
};
let definitions = [{ textEn: base.shortDefinition }];
const lookup = mock.fn<(args: Prisma.LemmaFindManyArgs) => Promise<Array<typeof base & { definitions: typeof definitions }>>>(
  async () => [{ ...base, definitions }],
);
let source: typeof import("@/lib/search/prisma-source")["prismaSearchDataSource"];

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  const globals = globalThis as unknown as { prisma?: unknown };
  const previousPrisma = globals.prisma;
  process.env.DATABASE_URL = "postgresql://unused:unused@127.0.0.1:1/unused";
  globals.prisma = { lemma: { findMany: lookup } };
  try {
    ({ prismaSearchDataSource: source } = await import("@/lib/search/prisma-source"));
  } finally {
    if (previousPrisma === undefined) delete globals.prisma;
    else globals.prisma = previousPrisma;
    if (databaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = databaseUrl;
  }
});

it("selects the canonical breakdown from the lemma and the meaning from its first sense", async () => {
  const [result] = await source.findLemmasByNormalizedText("pelo");
  assert.equal(result.shortDefinition, base.shortDefinition);
  assert.deepEqual(result.contractionParts, ["por", "o"]);
  assert.equal(lookup.mock.calls[0].arguments[0].select?.contractionParts, true);
  assert.deepEqual(lookup.mock.calls[0].arguments[0].select?.definitions, {
    select: { textEn: true },
    orderBy: [{ order: "asc" }], take: 1,
  });
});

it("keeps the canonical breakdown when the displayed sense changes", async () => {
  definitions = [
    { textEn: "First meaning." },
    { textEn: "Second meaning." },
  ];
  const [result] = await source.findLemmasByNormalizedText("pelo");
  assert.equal(result.shortDefinition, "First meaning.");
  assert.deepEqual(result.contractionParts, ["por", "o"]);
});

it("retains the lemma breakdown even when there are no senses", async () => {
  definitions = [];
  const [result] = await source.findLemmasByNormalizedText("pelo");
  assert.equal(result.shortDefinition, null);
  assert.deepEqual(result.contractionParts, ["por", "o"]);
});

it("returns an empty array when the lemma has no breakdown", async () => {
  base.contractionParts = [];
  const [result] = await source.findLemmasByNormalizedText("pelo");
  assert.deepEqual(result.contractionParts, []);
});
