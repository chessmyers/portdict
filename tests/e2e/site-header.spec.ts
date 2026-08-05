import { expect, test } from "@playwright/test";
import { GRAMMAR_GUIDES } from "../../lib/grammar/guides";

test("desktop navigation opens the grammar menu and reaches its hub", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");

  const grammarButton = page.getByRole("button", { name: "Grammar" });
  await expect(grammarButton).toBeVisible();
  await grammarButton.click();

  const verbConjugations = page.getByRole("link", {
    name: "Verb conjugations",
  });
  await expect(verbConjugations).toBeVisible();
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

  const menuButton = page.getByRole("button", { name: "Menu" });
  await menuButton.click();
  await expect(
    page.getByRole("link", { name: "Portuguese grammar" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("link", { name: "Portuguese grammar" }),
  ).toBeHidden();
  await expect(menuButton).toBeFocused();
});

test("all configured guide stubs render and unknown grammar routes are missing", async ({
  request,
}) => {
  for (const guide of GRAMMAR_GUIDES) {
    const response = await request.get(guide.path);

    await expect(response, guide.path).toBeOK();
    const body = await response.text();
    expect(body, guide.path).toContain(guide.titlePt);
    expect(body, guide.path).toContain("Guide coming soon");
    expect(body, guide.path).toContain("noindex");
  }

  const missingResponse = await request.get("/grammar/not-configured");
  const missingBody = await missingResponse.text();
  expect(missingBody).toContain("We could not find that dictionary entry.");
  expect(missingBody).toContain("noindex");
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
