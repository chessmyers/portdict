import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildLemmaSeo } from "@/lib/seo";
import { buildSiteTitle, SITE_DESCRIPTOR, SITE_NAME } from "@/lib/site";

describe("site branding", () => {
  it("builds consistent default and page titles", () => {
    assert.equal(buildSiteTitle(), `${SITE_NAME} | ${SITE_DESCRIPTOR}`);
    assert.equal(buildSiteTitle("Search"), `Search | ${SITE_NAME}`);
  });
});

describe("buildLemmaSeo", () => {
  it("builds Portuguese-to-English metadata from lexical content", () => {
    const seo = buildLemmaSeo({
      text: "beber",
      language: "PT",
      partOfSpeech: "VERB",
      slug: "beber",
      definitions: [
        {
          textEn: "To take liquid into the mouth and swallow it.",
          translations: [{ text: "drink" }],
        },
      ],
    });

    assert.equal(
      seo.title,
      "beber - Portuguese-English Dictionary | PortDict.com",
    );
    assert.equal(seo.canonicalPath, "/pt/beber");
    assert.match(seo.description, /To take liquid/);
    assert.match(seo.description, /English translation: drink/);
  });

  it("builds English-to-Portuguese metadata from lexical content", () => {
    const seo = buildLemmaSeo({
      text: "house",
      language: "EN",
      partOfSpeech: "NOUN",
      slug: "house",
      definitions: [
        {
          textEn: "A building for people to live in.",
          translations: [{ text: "casa" }],
        },
      ],
    });

    assert.equal(
      seo.title,
      "house - English-Portuguese Dictionary | PortDict.com",
    );
    assert.equal(seo.canonicalPath, "/en/house");
    assert.match(seo.description, /A building for people to live in/);
    assert.match(seo.description, /Portuguese translation: casa/);
  });

  it("uses the stored unique slug for ambiguous lemma canonicals", () => {
    const seo = buildLemmaSeo({
      text: "como",
      language: "PT",
      partOfSpeech: "CONJUNCTION",
      slug: "como-conjunction",
      definitions: [],
    });

    assert.equal(seo.canonicalPath, "/pt/como-conjunction");
    assert.match(
      seo.description,
      /meanings, translations, examples, and usage/,
    );
  });
});
