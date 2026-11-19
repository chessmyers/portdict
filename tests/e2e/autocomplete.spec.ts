import { expect, test } from "@playwright/test";
import type { SuggestionResponseItem } from "@/lib/search/suggestions";

const noun: SuggestionResponseItem = {
  displayText: "casas", normalizedText: "casas", language: "PT",
  partOfSpeech: "NOUN", gender: "FEMININE", kind: "form", formSource: "alias",
  description: "Plural form of casa.", formLabel: "Plural",
  shortDefinition: "A building where someone lives.",
  href: "/pt/casa-noun?form=casas",
  rootLemma: { text: "casa", normalizedText: "casa", language: "PT", partOfSpeech: "NOUN", href: "/pt/casa-noun" },
};
const verb: SuggestionResponseItem = {
  ...noun, partOfSpeech: "VERB", gender: null, formSource: "conjugation",
  description: "tu casas", formLabel: null, shortDefinition: "To marry; to get married.",
  href: "/pt/casar-verb?form=casas",
  rootLemma: { text: "casar", normalizedText: "casar", language: "PT", partOfSpeech: "VERB", href: "/pt/casar-verb" },
};
const related: SuggestionResponseItem = {
  ...verb, displayText: "casasse", normalizedText: "casasse", href: "/pt/casar-verb?form=casasse",
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/suggest?**", route => route.fulfill({ json: [noun, verb, related] }));
  await page.goto("/");
});

for (const width of [320, 390, 1280]) {
  test(`compact autocomplete shows meanings and fits at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const search = page.getByRole("combobox", { name: "Search a word" });
    await search.fill("casas");
    const options = page.getByRole("option");
    await expect(options).toHaveCount(3);
    await expect(options.first()).toContainText("Plural of casa");
    await expect(options.first()).toContainText(noun.shortDefinition!);
    await expect(options.nth(1)).toContainText("Form of casar");
    await expect(options.nth(1)).toContainText(verb.shortDefinition!);
    await expect(page.getByText("Related forms", { exact: true })).toHaveCount(1);
    await expect(page.getByRole("link", { name: "See all results" })).toHaveAttribute("href", "/search?q=casas");
    const listbox = page.getByRole("listbox");
    const bounds = await listbox.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(await listbox.evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    for (const option of await options.all()) {
      expect(await option.evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    }
    await search.press("ArrowDown");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
    await search.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.screenshot({ path: testInfo.outputPath(`autocomplete-${width}.png`), fullPage: true });
    await search.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
  });
}

test("handles missing definitions without repeating the root in a description", async ({ page }) => {
  await page.route("**/api/suggest?**", route => route.fulfill({ json: [
    { ...noun, shortDefinition: null },
    { ...verb, kind: "lemma", rootLemma: null, description: null, shortDefinition: null },
  ] }));
  await page.getByRole("combobox", { name: "Search a word" }).fill("casas");
  const options = page.getByRole("option");
  await expect(options.first()).toHaveText(/casas.*PT.*Noun.*Feminine.*Plural of casa/);
  await expect(options.first()).not.toContainText("of casa. of casa");
  await expect(options.nth(1)).toContainText("Open dictionary entry.");
});

test("Enter uses the highlighted form's stored URL", async ({ page }) => {
  // Observe navigation without requiring fixture lemmas in the database.
  await page.route(
    url => url.pathname === "/pt/casar-verb" && url.searchParams.get("form") === "casas",
    route => route.fulfill({ contentType: "text/html", body: "<h1>Selected casar</h1>" }),
  );
  const search = page.getByRole("combobox", { name: "Search a word" });
  await search.fill("casas");
  await expect(page.getByRole("option")).toHaveCount(3);
  await search.press("ArrowDown");
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/pt\/casar-verb\?form=casas$/);
});

test("shows the translation under the Portuguese suggestion and opens the stored entry", async ({ page }) => {
  const href = "/pt/p%C3%A3o-noun";
  const translation: SuggestionResponseItem = {
    displayText: "pão", normalizedText: "bread", language: "PT",
    partOfSpeech: "NOUN", gender: "MASCULINE", kind: "translation",
    matchedTranslation: "bread", formSource: null, formLabel: null, description: null,
    shortDefinition: "A food made from flour.", href, rootLemma: null,
  };
  await page.route("**/api/suggest?**", route => route.fulfill({ json: [translation] }));
  await page.route(
    url => url.pathname === href,
    route => route.fulfill({ contentType: "text/html", body: "<h1>Selected pão</h1>" }),
  );
  const search = page.getByRole("combobox", { name: "Search a word" });
  await search.fill("brea");
  const option = page.getByRole("option");
  await expect(option).toContainText("pão");
  await expect(option.locator('[lang="en"]')).toHaveText("bread");
  await expect(option).toContainText("A food made from flour.");
  await option.click();
  await expect(page).toHaveURL(/\/pt\/p%C3%A3o-noun$/);
});
