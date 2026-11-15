import assert from "node:assert/strict";
import { afterEach, before, describe, it, mock } from "node:test";
import { Language, type Prisma } from "@prisma/client";
import { buildLemmaHref } from "@/lib/routes";

let findLemmaForPage: typeof import("@/lib/dictionary/lemma-page-query")["findLemmaForPage"];
const lookup = mock.fn<(args: Prisma.LemmaFindUniqueArgs) => Promise<unknown>>(
  async () => null,
);

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  const globals = globalThis as unknown as { prisma?: unknown };
  const previousPrisma = globals.prisma;
  process.env.DATABASE_URL = "postgresql://unused:unused@127.0.0.1:1/unused";
  globals.prisma = { lemma: { findUnique: lookup } };

  try {
    ({ findLemmaForPage } = await import("@/lib/dictionary/lemma-page-query"));
  } finally {
    if (previousPrisma === undefined) {
      delete globals.prisma;
    } else {
      globals.prisma = previousPrisma;
    }
    if (databaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = databaseUrl;
    }
  }
});

afterEach(() => {
  lookup.mock.resetCalls();
  lookup.mock.mockImplementation(async () => null);
});

describe("findLemmaForPage", () => {
  it("resolves each homograph by its generated link regardless of source identity", async () => {
    const rows = [
      {
        id: "unassigned",
        language: Language.PT,
        slug: "lama-noun",
        sourceKey: null,
      },
      {
        id: "imported",
        language: Language.PT,
        slug: "lama-noun-common",
        sourceKey: "pt-lama-noun-common",
      },
      {
        id: "seeded",
        language: Language.PT,
        slug: "beber-verb",
        sourceKey: "initial-dictionary-seed:beber",
      },
    ];
    lookup.mock.mockImplementation(async ({ where }) =>
      rows.find(
        (row) =>
          row.language === where.language_slug?.language &&
          row.slug === where.language_slug.slug,
      ) ?? null,
    );

    for (const row of rows) {
      const href = buildLemmaHref(row);
      const result = await findLemmaForPage(
        row.language,
        href.slice("/pt/".length),
      );
      assert.equal(result?.id, row.id);
    }

    assert.equal(lookup.mock.callCount(), rows.length);
  });

  it("returns null for an unknown slug without looking up normalized spelling", async () => {
    assert.equal(await findLemmaForPage(Language.PT, "beber"), null);
    assert.equal(lookup.mock.callCount(), 1);
    assert.deepEqual(lookup.mock.calls[0].arguments[0].where, {
      language_slug: { language: Language.PT, slug: "beber" },
    });
  });

  it("rejects invalid slugs before querying", async () => {
    lookup.mock.mockImplementation(async () => {
      throw new Error("Invalid slugs must not query the database.");
    });

    assert.equal(await findLemmaForPage(Language.PT, "bad%2Fslug"), null);
    assert.equal(lookup.mock.callCount(), 0);
  });
});
