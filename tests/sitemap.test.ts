import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildSitemapIndex,
  buildSitemapPage,
  getSitemapPageCount,
  LEMMAS_PER_SITEMAP,
  parseSitemapPage,
} from "@/lib/sitemap";

const siteUrl = new URL("https://portdict.com");

describe("dictionary sitemap", () => {
  it("lists a root-level sitemap for each bounded page", () => {
    assert.equal(getSitemapPageCount(0), 1);
    assert.equal(getSitemapPageCount(LEMMAS_PER_SITEMAP), 1);
    assert.equal(getSitemapPageCount(LEMMAS_PER_SITEMAP + 1), 2);
    assert.equal(getSitemapPageCount(38_104), 20);

    const xml = buildSitemapIndex(siteUrl, 2);
    assert.deepEqual([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]), [
      "https://portdict.com/sitemap.xml?page=1",
      "https://portdict.com/sitemap.xml?page=2",
    ]);
  });

  it("limits requests to canonical, in-range page numbers", () => {
    assert.equal(parseSitemapPage("1"), 1);
    assert.equal(parseSitemapPage("50000"), 50_000);
    for (const value of ["", "0", "-1", "01", "1.0", "1e2", "50001"]) {
      assert.equal(parseSitemapPage(value), null);
    }
  });

  it("lists only canonical entry URLs and eligible guide URLs", () => {
    const xml = buildSitemapPage(siteUrl, 1, [
      { language: "PT", slug: "pão-noun" },
      { language: "EN", slug: "folk's-noun" },
      { language: "PT", slug: "casa/invalid" },
      { language: "PT", slug: ".." },
    ], [
      { path: "/grammar/pronunciation", status: "published" },
      { path: "/grammar/imperative", status: "draft" },
    ]);

    assert.ok(xml);
    assert.deepEqual([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]), [
      "https://portdict.com/",
      "https://portdict.com/grammar/pronunciation",
      "https://portdict.com/pt/p%C3%A3o-noun",
      "https://portdict.com/en/folk&apos;s-noun",
    ]);
    assert.equal(buildSitemapPage(siteUrl, 2, []), null);
  });
});
