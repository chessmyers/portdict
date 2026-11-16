import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ContractionBreakdown from "@/components/dictionary/contraction-breakdown";

function render(parts: readonly string[], result: string) {
  return renderToStaticMarkup(createElement(ContractionBreakdown, { parts, result }));
}

describe("ContractionBreakdown", () => {
  it("renders ordered parts and the result as plain text", () => {
    const html = render(["de", "o"], "do");
    assert.match(html, /Formed from.*>de<.*>\+<.*>o<.*>→<.*>do</);
    assert.doesNotMatch(html, /<a\b|<button\b/);
  });

  it("preserves repeated and three-part breakdowns", () => {
    assert.match(render(["a", "a"], "à"), />a<.*>\+<.*>a<.*>à</);
    assert.match(render(["em", "aquela", "outra"], "naqueloutra"), />em<.*>\+<.*>aquela<.*>\+<.*>outra</);
  });

  it("omits missing or incomplete breakdowns", () => {
    assert.equal(render([], "do"), "");
    assert.equal(render(["de"], "do"), "");
  });
});
