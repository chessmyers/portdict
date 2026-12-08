import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ConjugationForm } from "@prisma/client";
import { TenseCard } from "@/components/dictionary/tense-card";
import { getPronunciationUrls } from "@/lib/dictionary/pronunciation";

function conjugation(
  id: string,
  form: string,
  overrides: Partial<ConjugationForm> = {},
): ConjugationForm {
  return {
    id,
    lemmaId: "acadeirar",
    form,
    normalizedForm: form,
    isDefective: false,
    mood: "indicative",
    tense: "preterite",
    person: "first",
    number: "plural",
    usageRegion: null,
    description: null,
    createdAt: new Date(0),
    ...overrides,
  };
}

function render(conjugations: ConjugationForm[], withPronunciation = false) {
  return renderToStaticMarkup(createElement(TenseCard, {
    mood: conjugations[0]?.mood ?? "indicative",
    tense: conjugations[0]?.tense ?? "preterite",
    conjugations,
    stem: "acadeir",
    pronunciationByConjugationId: withPronunciation
      ? Object.fromEntries(conjugations.map(({ id, form }) => [id, getPronunciationUrls(form)]))
      : undefined,
  }));
}

function textContent(html: string) {
  return html.replace(/<[^>]*>/g, "");
}

describe("TenseCard", () => {
  it("shows every regional variant in the matching person row, in input order", () => {
    const html = render([
      conjugation("brazil", "acadeiramos", { usageRegion: "BRAZIL" }),
      conjugation("portugal", "acadeirámos", { usageRegion: "PORTUGAL" }),
      conjugation("singular", "acadeirei", { number: "singular" }),
    ]);
    const rows = [...html.matchAll(/<dt\b[^>]*>(.*?)<\/dt><dd\b[^>]*>(.*?)<\/dd>/g)];

    assert.equal(rows.length, 6);
    assert.equal(textContent(rows[3][1]), "nós");
    assert.match(rows[3][2], /\(Portugal\)<\/span>.*aria-label="Why are there two spellings\?"/);
    assert.equal(textContent(rows[3][2]), "acadeiramos(Brazil)acadeirámos(Portugal)");
    assert.equal(textContent(rows[0][2]), "acadeirei");
    assert.doesNotMatch(rows[0][2], /Brazil|Portugal/);
  });

  it("keeps all unlabelled alternatives and missing-person placeholders", () => {
    const html = render([
      conjugation("first", "alternative one"),
      conjugation("second", "alternative two"),
      conjugation("third", "alternative three"),
    ]);
    const text = textContent(html);

    assert.match(text, /alternative onealternative twoalternative three/);
    assert.equal((text.match(/—/g) ?? []).length, 5);
    assert.doesNotMatch(text, /Brazil|Portugal|null|undefined|\(\)/);
    assert.doesNotMatch(html, /Why are there two spellings/);
  });

  it("labels matching unlabelled preterite spellings and shows one explanation", () => {
    const html = render([
      conjugation("accented", "casámos"),
      conjugation("plain", "casamos"),
      conjugation("unmatched", "descansamos"),
    ]);

    assert.match(textContent(html), /nóscasámos\(Portugal\)casamos\(Brazil\)descansamos/);
    assert.equal((html.match(/aria-label="Why are there two spellings\?"/g) ?? []).length, 1);
  });

  it("does not infer usage labels for the same spellings in another tense", () => {
    const html = render([
      conjugation("plain", "casamos", { tense: "present" }),
      conjugation("accented", "casámos", { tense: "present" }),
    ]);

    assert.doesNotMatch(textContent(html), /Brazil|Portugal/);
    assert.doesNotMatch(html, /Why are there two spellings/);
  });

  it("opens a pronunciation popup for each spelling in a regional pair", () => {
    const html = render([
      conjugation("plain", "casamos"),
      conjugation("accented", "casámos", { usageRegion: "PORTUGAL" }),
    ], true);

    assert.deepEqual(
      [...html.matchAll(/aria-label="([^"]+ pronunciation options)"/g)].map((match) => match[1]),
      [
        "casamos pronunciation options",
        "casámos pronunciation options",
      ],
    );
    assert.doesNotMatch(html, /aria-label="Play /);
  });

  it("keeps the pronunciation menu for a spelling without a regional counterpart", () => {
    const html = render([conjugation("shared", "casamos")], true);

    assert.match(html, /aria-label="casamos pronunciation options"/);
    assert.doesNotMatch(html, /aria-label="Play /);
  });

  it("shows regions for non-personal forms without labelling unmarked forms", () => {
    const nonPersonal = { mood: "participle", tense: "past", person: null, number: null };
    const html = render([
      conjugation("brazil", "regional form", { ...nonPersonal, usageRegion: "BRAZIL" }),
      conjugation("portugal", "another form", { ...nonPersonal, usageRegion: "PORTUGAL" }),
      conjugation("unmarked", "shared form", nonPersonal),
    ]);
    const items = [...html.matchAll(/<li\b[^>]*>(.*?)<\/li>/g)];

    assert.deepEqual(items.map((item) => textContent(item[1])), [
      "regional form(Brazil)",
      "another form(Portugal)",
      "shared form",
    ]);
  });

  it("shows a dash followed by an info button for flagged slots", () => {
    const html = render([
      conjugation("defective", "", { isDefective: true, number: "singular" }),
      conjugation("valid", "acadeiramos"),
    ]);
    const rows = [...html.matchAll(/<dt\b[^>]*>(.*?)<\/dt><dd\b[^>]*>(.*?)<\/dd>/g)];

    assert.match(rows[0][2], /—<\/span><button\b[^>]*aria-label="About this defective form"/);
    assert.equal(textContent(rows[0][2]), "—");
    assert.equal(textContent(rows[1][2]), "—");
    assert.doesNotMatch(rows[1][2], /<button\b/);
    assert.equal(textContent(rows[3][2]), "acadeiramos");
    assert.doesNotMatch(html, /Why are there two spellings/);
  });
});
