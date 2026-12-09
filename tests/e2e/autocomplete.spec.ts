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

test("waits 700 ms after the latest edit before requesting suggestions", async ({ page }) => {
  const start = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 60_000));

  const queries: string[] = [];
  await page.route("**/api/suggest?**", route => {
    const query = new URL(route.request().url()).searchParams.get("q");
    queries.push(query ?? "");
    return route.fulfill({ json: [noun] });
  });

  const search = page.getByRole("combobox", { name: "Search a word" });
  await search.fill("cas");
  await page.clock.runFor(500);
  await search.fill("casas");
  await page.clock.runFor(699);
  expect(queries).toEqual([]);

  await page.clock.runFor(1);
  await expect(page.getByRole("option")).toHaveCount(1);
  expect(queries).toEqual(["casas"]);
});

for (const [path, query] of [["/pt/beber-verb?form=bebo", "bebo"], ["/search?q=como", "como"]]) {
  test(`waits for interaction before fetching prefilled suggestions on ${path}`, async ({ page }) => {
    test.slow();
    const queries: string[] = [];
    await page.route("**/api/suggest?**", route => {
      queries.push(new URL(route.request().url()).searchParams.get("q") ?? "");
      return route.fulfill({ json: [noun] });
    });

    await page.goto(path);
    const search = page.getByRole("combobox", { name: "Search a word" });
    await expect(search).toHaveValue(query);
    await expect(search).toHaveAttribute("aria-expanded", "false");
    await expect(page.waitForRequest("**/api/suggest?**", { timeout: 1300 })).rejects.toThrow(/Timeout/);
    expect(queries).toEqual([]);

    await search.focus();
    const option = page.getByRole("option");
    await expect(option).toHaveCount(1);
    expect(queries).toEqual([query]);
    await search.press("ArrowDown");
    await expect(option).toHaveAttribute("aria-selected", "true");
  });
}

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

test.describe("touchscreen autocomplete", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 844 }]) {
    test(`keeps the homepage tagline below the header at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.evaluate(() => document.fonts.ready);

      const tagline = page.locator('[data-slot="badge"]').filter({
        hasText: "Your bridge between Portuguese and English",
      });
      const headerGap = () => tagline.evaluate(element => {
        const header = document.querySelector("header")!;
        return element.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
      });

      const initialGap = await headerGap();
      const search = page.getByRole("combobox", { name: "Search a word" });
      await search.tap();
      await search.fill("casas");
      await expect(page.getByRole("option")).toHaveCount(3);
      const openGap = await headerGap();
      expect(openGap).toBeGreaterThan(0);
      expect(openGap).toBeCloseTo(initialGap);

      await page.getByRole("button", { name: "Clear search" }).tap();
      await expect(page.getByRole("listbox")).toHaveCount(0);
      expect(await headerGap()).toBeCloseTo(initialGap);
    });
  }

  test("keeps suggestions tappable after the input loses focus", async ({ page }) => {
    await page.route(
      url => url.pathname === "/pt/casa-noun" && url.searchParams.get("form") === "casas",
      route => route.fulfill({ contentType: "text/html", body: "<h1>Selected casa</h1>" }),
    );
    const search = page.getByRole("combobox", { name: "Search a word" });
    const suggestion = page.getByRole("option").first().getByRole("button");
    await search.tap();
    await search.fill("casas");
    await expect(suggestion).toBeVisible();

    await page.getByRole("heading", { level: 1 }).tap();
    await expect(search).not.toBeFocused();
    await expect(search).toHaveAttribute("aria-expanded", "true");
    await expect(suggestion).toBeVisible();
    await suggestion.tap();
    await expect(page).toHaveURL(/\/pt\/casa-noun\?form=casas$/);
  });

  test("shows pending suggestions after the input loses focus", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const response = Promise.withResolvers<void>();
    await page.route("**/api/suggest?**", async route => {
      await response.promise;
      await route.fulfill({ json: [noun, verb, related] });
    });
    const search = page.getByRole("combobox", { name: "Search a word" });
    const loadingMessage = page.getByText("Loading suggestions...", { exact: true });
    const dots = loadingMessage.locator('[aria-hidden="true"] > span');
    await search.tap();
    try {
      await Promise.all([
        page.waitForRequest("**/api/suggest?**"),
        search.fill("casas"),
      ]);
      await expect(page.getByRole("listbox")).toHaveAttribute("aria-busy", "true");
      await search.blur();
      await expect(search).not.toBeFocused();
      await expect(loadingMessage).toBeVisible();
      await expect.poll(() => dots.evaluateAll(elements => elements.map(dot => {
        const { animationDelay, animationDuration } = getComputedStyle(dot);
        return { count: dot.getAnimations().length, animationDelay, animationDuration };
      }))).toEqual([
        { count: 1, animationDelay: "0s", animationDuration: "0.9s" },
        { count: 1, animationDelay: "0.15s", animationDuration: "0.9s" },
        { count: 1, animationDelay: "0.3s", animationDuration: "0.9s" },
      ]);

      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(loadingMessage).toBeVisible();
      await expect.poll(() => dots.evaluateAll(elements =>
        elements.map(dot => dot.getAnimations().length),
      )).toEqual([0, 0, 0]);
    } finally {
      response.resolve();
    }

    await expect(page.getByRole("option")).toHaveCount(3);
    await expect(loadingMessage).toHaveCount(0);
  });
});

test("pairs a Portuguese headword with English only when the translation matches", async ({ page }) => {
  const href = "/pt/p%C3%A3o-noun";
  const lemma: SuggestionResponseItem = {
    displayText: "pão", normalizedText: "pao", language: "PT",
    partOfSpeech: "NOUN", gender: "MASCULINE", kind: "lemma",
    formSource: null, formLabel: null, description: null,
    shortDefinition: "A food made from flour.", href, rootLemma: null,
  };
  const translation: SuggestionResponseItem = {
    ...lemma, normalizedText: "bread", kind: "translation", matchedTranslation: "bread",
  };
  await page.route("**/api/suggest?**", route => {
    const query = new URL(route.request().url()).searchParams.get("q");
    return route.fulfill({ json: [query === "pão" ? lemma : translation] });
  });
  await page.route(
    url => url.pathname === href,
    route => route.fulfill({ contentType: "text/html", body: "<h1>Selected pão</h1>" }),
  );
  await page.setViewportSize({ width: 320, height: 900 });
  const search = page.getByRole("combobox", { name: "Search a word" });
  const option = page.getByRole("option");

  await search.fill("pão");
  await expect(option.getByText("PT", { exact: true })).toBeVisible();
  await expect(option.getByText("EN", { exact: true })).toHaveCount(0);
  await expect(option.locator('[lang="en"]')).toHaveCount(0);

  await search.fill("brea");
  await expect(option.getByText("EN", { exact: true })).toBeVisible();
  await expect(option).toHaveAccessibleName(/pão\s+English translation\s+bread/);
  await expect(option).toContainText("A food made from flour.");
  expect(await option.evaluate(element => element.scrollWidth <= element.clientWidth)).toBeTruthy();
  await option.click();
  await expect(page).toHaveURL(/\/pt\/p%C3%A3o-noun$/);
});
