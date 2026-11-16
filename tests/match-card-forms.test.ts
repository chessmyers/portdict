import assert from "node:assert/strict";
import { before, describe, it, mock } from "node:test";
import type { Prisma } from "@prisma/client";
import { loadMatchCardForms, type MatchCardFormAlias } from "@/lib/search/match-card-forms";
import { matchCardFixtures } from "./helpers/match-card-fixtures";

const noun = matchCardFixtures[1].match;
const adjective = matchCardFixtures[2].match;

function alias(
  lemmaId: string,
  term: string,
  overrides: Partial<MatchCardFormAlias> = {},
): MatchCardFormAlias {
  return { lemmaId, term, formKind: "INFLECTION", gender: null, number: "PLURAL", ...overrides };
}

describe("loadMatchCardForms", () => {
  it("loads all eligible lemma IDs in one call and deduplicates lemma IDs", async () => {
    const lookup = mock.fn(async () => [alias(noun.lemma.id, "casas")]);
    const forms = await loadMatchCardForms(
      [noun, adjective, noun, matchCardFixtures[0].match], lookup,
    );
    assert.equal(lookup.mock.callCount(), 1);
    assert.deepEqual(lookup.mock.calls[0].arguments, [[noun.lemma.id, adjective.lemma.id]]);
    assert.deepEqual(forms.get(noun.lemma.id), { feminine: [], plural: ["casas"] });
  });

  it("skips the lookup for empty results or results without nouns and adjectives", async () => {
    const lookup = mock.fn(async () => []);
    for (const matches of [[], [matchCardFixtures[0].match, matchCardFixtures[8].match]]) {
      assert.equal((await loadMatchCardForms(matches, lookup)).size, 0);
    }
    assert.equal(lookup.mock.callCount(), 0);
  });

  it("uses only structured inflection metadata and keeps forms with their lemma", async () => {
    const forms = await loadMatchCardForms([noun, adjective], async () => [
      alias(noun.lemma.id, "casas"),
      alias(adjective.lemma.id, "bonita", { gender: "FEMININE", number: "SINGULAR" }),
      alias(adjective.lemma.id, "bonitos", { gender: "MASCULINE" }),
      alias(adjective.lemma.id, "bonitas", { gender: "FEMININE" }),
      alias(adjective.lemma.id, "legado", { formKind: null }),
      alias(adjective.lemma.id, "bonitinho", { formKind: "DIMINUTIVE" }),
      alias(adjective.lemma.id, "unclassified", { number: null }),
      alias(noun.lemma.id, "feminine-noun", { gender: "FEMININE", number: "SINGULAR" }),
      alias("another-lemma", "unrelated"),
      alias(noun.lemma.id, "   "),
    ]);
    assert.deepEqual([...forms], [
      [noun.lemma.id, { feminine: [], plural: ["casas"] }],
      [adjective.lemma.id, { feminine: ["bonita"], plural: ["bonitos", "bonitas"] }],
    ]);
  });

  it("deduplicates NFC-equivalent terms while preserving accents and stored order", async () => {
    const forms = await loadMatchCardForms([noun], async () => [
      alias(noun.lemma.id, "avós"),
      alias(noun.lemma.id, "avo\u0301s"),
      alias(noun.lemma.id, "avôs"),
      alias(noun.lemma.id, "avós"),
    ]);
    assert.deepEqual(forms.get(noun.lemma.id)?.plural, ["avós", "avôs"]);
  });

  it("includes invariant forms marked as both singular and plural", async () => {
    const forms = await loadMatchCardForms([adjective], async () => [
      alias(adjective.lemma.id, "invariant", { number: "BOTH", gender: "FEMININE" }),
    ]);
    assert.deepEqual(forms.get(adjective.lemma.id), { feminine: ["invariant"], plural: ["invariant"] });
  });

  it("propagates lookup failures so the page can log them and render without forms", async () => {
    await assert.rejects(loadMatchCardForms([noun], async () => {
      throw new Error("Forms unavailable");
    }), /Forms unavailable/);
  });
});

let findMatchCardFormAliases: typeof import("@/lib/search/prisma-source")["findMatchCardFormAliases"];
const lookup = mock.fn<(args: Prisma.SearchAliasFindManyArgs) => Promise<MatchCardFormAlias[]>>(async () => []);

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  const globals = globalThis as unknown as { prisma?: unknown };
  const previousPrisma = globals.prisma;
  process.env.DATABASE_URL = "postgresql://unused:unused@127.0.0.1:1/unused";
  globals.prisma = { searchAlias: { findMany: lookup } };

  try {
    ({ findMatchCardFormAliases } = await import("@/lib/search/prisma-source"));
  } finally {
    if (previousPrisma === undefined) delete globals.prisma;
    else globals.prisma = previousPrisma;
    if (databaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = databaseUrl;
  }
});

it("queries only relevant form metadata in one batch without loading lemma relations", async () => {
  const ids = [noun.lemma.id, adjective.lemma.id];
  await findMatchCardFormAliases(ids);
  assert.equal(lookup.mock.callCount(), 1);
  assert.deepEqual(lookup.mock.calls[0].arguments[0], {
    where: {
      lemmaId: { in: ids },
      formKind: "INFLECTION",
      OR: [
        { number: { in: ["PLURAL", "BOTH"] } },
        { gender: "FEMININE", number: "SINGULAR" },
      ],
    },
    select: { lemmaId: true, term: true, formKind: true, gender: true, number: true },
    orderBy: [{ gender: "asc" }, { term: "asc" }],
  });
});
