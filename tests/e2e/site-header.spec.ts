import { expect, test } from "@playwright/test";
import { GRAMMAR_GUIDES } from "../../lib/grammar/guides";
import { SITE_DESCRIPTOR, SITE_NAME } from "../../lib/site";

test("desktop navigation opens the grammar menu and reaches a guide", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");

  const homeLink = page.getByRole("link", { name: `${SITE_NAME} home` });
  await expect(homeLink).toBeVisible();
  await expect(homeLink.getByText("PL", { exact: true })).toBeVisible();
  await expect(homeLink.getByText(SITE_NAME, { exact: true })).toBeVisible();
  await expect(
    homeLink.getByText(SITE_DESCRIPTOR, { exact: true }),
  ).toBeVisible();
  await expect(page).toHaveTitle(`${SITE_NAME} | ${SITE_DESCRIPTOR}`);

  const grammarButton = page.getByRole("button", { name: "Grammar" });
  await expect(grammarButton).toBeVisible();
  await grammarButton.click();

  const verbConjugations = page.getByRole("link", {
    name: "Verb conjugations",
  });
  await expect(verbConjugations).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Brazilian vs. European Portuguese" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Portuguese grammar" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Ambiguity and context" }),
  ).toHaveCount(0);
  await verbConjugations.click();

  await expect(page).toHaveURL(/\/grammar\/verb-conjugations$/);
  await expect(
    page.getByRole("heading", { name: "Conjugações verbais" }),
  ).toBeVisible();
});

test("mobile navigation fits the viewport and closes on Escape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");

  const homeLink = page.getByRole("link", { name: `${SITE_NAME} home` });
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
  await menuButton.click();
  await expect(
    page.getByRole("link", { name: "Verb conjugations" }),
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
    page.getByRole("link", { name: "Verb conjugations" }),
  ).toBeHidden();
  await expect(menuButton).toBeFocused();
});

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
      name: "Compare pronouns in the beber conjugation table",
    }),
  ).toHaveAttribute("href", "/search?q=beber");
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
    expect(body, guide.path).toContain("noindex");
  }

  const missingResponse = await request.get("/grammar/not-configured");
  const missingBody = await missingResponse.text();
  expect(missingBody).toContain("We could not find that dictionary entry.");
  expect(missingBody).toContain("noindex");

  for (const removedPath of [
    "/grammar",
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
  await page.goto("/pt/beber");

  await expect(
    page.getByRole("link", { name: "Learn how to use Pretérito perfeito" }),
  ).toHaveAttribute(
    "href",
    "/grammar/verb-conjugations/indicative/preterite-perfect",
  );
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
