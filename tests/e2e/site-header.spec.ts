import { expect, test } from "@playwright/test";
import { GRAMMAR_GUIDES } from "../../lib/grammar/guides";
import { SITE_DESCRIPTOR, SITE_NAME } from "../../lib/site";
import { THEME_STORAGE_KEY } from "../../lib/theme";

test("theme follows the system preference and persists an explicit choice", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");

  const root = page.locator("html");
  const toggle = page.locator("[data-theme-toggle]");
  const header = page.getByRole("banner");

  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(toggle).toHaveAccessibleName("Switch to dark mode");
  await expect(toggle.locator(".theme-toggle-moon")).toBeVisible();
  await expect(toggle.locator(".theme-toggle-sun")).toBeHidden();
  await expect(header.locator(".site-logo-light")).toBeVisible();
  await expect(header.locator(".site-logo-dark")).toBeHidden();

  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();

  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAccessibleName("Switch to light mode");
  await expect(toggle.locator(".theme-toggle-sun")).toBeVisible();
  await expect(toggle.locator(".theme-toggle-moon")).toBeHidden();
  await expect(header.locator(".site-logo-dark")).toBeVisible();
  await expect(header.locator(".site-logo-light")).toBeHidden();

  await toggle.click();

  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(header.locator(".site-logo-light")).toBeVisible();
  await expect(header.locator(".site-logo-dark")).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Switch to dark mode" }),
  ).toBeVisible();
  await expect(toggle.locator(".theme-toggle-moon")).toBeVisible();
  await expect(toggle.locator(".theme-toggle-sun")).toBeHidden();
  expect(
    await page.evaluate(
      (storageKey) => localStorage.getItem(storageKey),
      THEME_STORAGE_KEY,
    ),
  ).toBe("light");

  await page.reload();

  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(
    page.getByRole("button", { name: "Switch to dark mode" }),
  ).toBeVisible();
});

test("desktop navigation opens the grammar menu and reaches a guide", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");

  const homeLink = page
    .getByRole("banner")
    .getByRole("link", { name: `${SITE_NAME} home` });
  await expect(homeLink).toBeVisible();
  await expect(homeLink.locator(".site-logo-light")).toBeVisible();
  await expect(homeLink.locator(".site-logo-dark")).toBeHidden();
  await expect(homeLink.getByText(SITE_NAME, { exact: true })).toBeVisible();
  await expect(
    homeLink.getByText(SITE_DESCRIPTOR, { exact: true }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Portuguese–English Dictionary | PortDict");

  const grammarButton = page.getByRole("button", { name: "Reference" });
  await expect(grammarButton).toBeVisible();
  const themeToggle = page.getByRole("button", { name: /Switch to .* mode/ });
  await expect(page.getByRole("link", { name: "How to use", exact: true })).toHaveCount(0);
  const [themeBox, referenceBox] = await Promise.all([
    themeToggle.boundingBox(),
    grammarButton.boundingBox(),
  ]);
  expect(themeBox).not.toBeNull();
  expect(referenceBox).not.toBeNull();
  expect(themeBox!.x).toBeGreaterThan(referenceBox!.x);
  await grammarButton.click();

  const conjugationTables = page.getByRole("link", {
    name: "Conjugation Tables",
  });
  await expect(conjugationTables).toBeVisible();
  await expect(page.getByRole("link", { name: "Verb conjugations", exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Brazilian vs. European Portuguese" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Portuguese grammar" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Ambiguity and context" }),
  ).toHaveCount(0);
  await conjugationTables.click();

  await expect(page).toHaveURL(/\/grammar\/conjugation-tables$/);
  await expect(
    page.getByRole("heading", { name: "Tabelas de conjugação" }),
  ).toBeVisible();
});

test("mobile navigation fits the viewport and closes on Escape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");

  const homeLink = page
    .getByRole("banner")
    .getByRole("link", { name: `${SITE_NAME} home` });
  await expect(homeLink).toBeVisible();
  const descriptor = homeLink.getByText(SITE_DESCRIPTOR, { exact: true });
  await expect(descriptor).toBeVisible();
  expect(
    await descriptor.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  const menuButton = page.getByRole("button", { name: "Menu" });
  const themeToggle = page.getByRole("button", { name: /Switch to .* mode/ });
  const [themeBox, menuBox] = await Promise.all([
    themeToggle.boundingBox(),
    menuButton.boundingBox(),
  ]);
  expect(themeBox).not.toBeNull();
  expect(menuBox).not.toBeNull();
  expect(themeBox!.x).toBeGreaterThan(menuBox!.x);
  await menuButton.click();
  await expect(
    page.getByRole("link", { name: "Conjugation Tables" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Brazilian vs. European Portuguese" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("link", { name: "Conjugation Tables" }),
  ).toBeHidden();
  await expect(menuButton).toBeFocused();
});

for (const { layout, width, menu } of [
  { layout: "desktop", width: 1280, menu: "Reference" },
  { layout: "mobile", width: 320, menu: "Menu" },
]) {
  test(`the ${layout} Reference menu opens the pronunciation comparison`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");

    await page.getByRole("button", { name: menu, exact: true }).click();
    await page.getByRole("link", { name: "Pronunciation", exact: true }).click();

    await expect(page).toHaveURL(/\/grammar\/pronunciation$/);
    await expect(page.getByRole("heading", { name: "Pronúncia" })).toBeVisible();
    for (const heading of ["Vowels", "Vowel combinations", "Nasal vowels", "Consonants"]) {
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }

    const table = page.getByRole("table").last();
    await expect(table.getByRole("columnheader")).toHaveText([
      "Word",
      "Portugal (PT)",
      "Brazil (BR)",
    ]);
    const dia = table.getByRole("row").filter({
      has: page.getByText("dia", { exact: true }),
    });
    await expect(dia.getByRole("cell").nth(1)).toContainText("[ˈdiɐ]");
    await expect(dia.getByRole("cell").nth(2)).toContainText("[ˈdʒiɐ]");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    expect(
      await table.evaluate((element) =>
        element.getBoundingClientRect().width <= element.parentElement!.clientWidth,
      ),
    ).toBe(true);
  });
}

test("the Brazilian and European Portuguese guide compares both varieties accessibly", async ({
  page,
}) => {
  await page.goto("/grammar/brazilian-vs-european-portuguese");

  await expect(
    page.getByRole("heading", {
      name: "Português brasileiro e português europeu",
    }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "At a glance" })).toBeVisible();
  await expect(page.locator('blockquote[lang="pt-BR"]')).toHaveCount(4);
  await expect(page.locator('blockquote[lang="pt-PT"]')).toHaveCount(4);
  await expect(
    page.getByRole("link", {
      name: "beber conjugation table",
    }),
  ).toHaveAttribute("href", "/pt/beber-verb#conjugations-heading");
  await expect(page.getByRole("link", { name: "leite" })).toHaveAttribute(
    "href",
    "/pt/leite-noun",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/grammar\/brazilian-vs-european-portuguese$/,
  );

  const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(
    breadcrumb.getByRole("link", { name: "Dictionary" }),
  ).toHaveAttribute("href", "/");
  await expect(
    breadcrumb.getByRole("link", { name: "Portuguese grammar" }),
  ).toHaveCount(0);
});

test("all configured guides render starter content and unknown routes are missing", async ({
  request,
}) => {
  for (const guide of GRAMMAR_GUIDES) {
    const response = await request.get(guide.path);

    await expect(response, guide.path).toBeOK();
    const body = await response.text();
    expect(body, guide.path).toContain(guide.titlePt);
    expect(body, guide.path).not.toContain("Guide coming soon");
    const robots = body.match(/<meta name="robots" content="([^"]+)"/)?.[1];
    expect(robots, guide.path).toBe(
      guide.status === "published" ? "index, follow" : "noindex, follow",
    );
  }

  const missingResponse = await request.get("/grammar/not-configured");
  const missingBody = await missingResponse.text();
  expect(missingBody).toContain("We could not find that dictionary entry.");
  expect(missingBody).toContain("noindex");

  for (const removedPath of [
    "/grammar",
    "/grammar/verb-conjugations",
    "/grammar/ambiguity-and-context",
  ]) {
    const removedResponse = await request.get(removedPath);
    expect(removedResponse.status(), removedPath).toBe(404);
  }
});

test("a tense lesson follows the authoring order and exposes bilingual practice", async ({
  page,
}) => {
  await page.goto(
    "/grammar/verb-conjugations/indicative/preterite-perfect",
  );

  for (const heading of [
    "When it is used",
    "How it is formed",
    "Bilingual examples",
    "Comparison with related forms",
    "Common mistakes",
    "Try it in the dictionary",
    "Related guides",
  ]) {
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }

  await expect(page.locator('blockquote[lang="pt-BR"]')).toHaveCount(3);
  await expect(page.getByText("I drank coffee yesterday.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Look up “bebi” in the dictionary" }),
  ).toHaveAttribute("href", "/search?q=bebi");
});

test("grouped imperative links retain their section anchors", async ({ page }) => {
  await page.goto("/grammar/verb-conjugations/imperative#negative");

  const negativeSection = page.locator("#negative");
  await expect(negativeSection).toBeVisible();
  await expect(
    negativeSection.getByRole("heading", { name: "Imperativo negativo" }),
  ).toBeVisible();
});

test("dictionary verb forms link to their matching grammar guides", async ({
  page,
}) => {
  await page.goto("/pt/beber-verb");

  await expect(
    page.getByRole("heading", { name: "Pretérito perfeito", exact: true })
      .getByRole("link", { name: "Pretérito perfeito", exact: true }),
  ).toHaveAttribute(
    "href",
    "/grammar/verb-conjugations/indicative/preterite-perfect",
  );
  await expect(page.getByText("Learn how to use this form")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Learn about the Portuguese infinitive" }),
  ).toHaveAttribute(
    "href",
    "/grammar/verb-conjugations/non-finite-forms/infinitive",
  );
  await expect(
    page.getByRole("link", { name: "Learn about the Portuguese gerund" }),
  ).toHaveAttribute(
    "href",
    "/grammar/verb-conjugations/non-finite-forms/gerund",
  );
  await expect(
    page.getByRole("link", {
      name: "Learn about the Portuguese past participle",
    }),
  ).toHaveAttribute(
    "href",
    "/grammar/verb-conjugations/non-finite-forms/past-participle",
  );
});
