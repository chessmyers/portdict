import { expect, test } from "@playwright/test";

test("searching bebo lands on beber with form notice and conjugations", async ({
  page,
}) => {
  await page.goto("/");

  await page.getByRole("combobox", { name: "Search a word" }).fill("bebo");
  await page.getByRole("button", { name: "Search", exact: true }).click();

  await page.waitForURL(/\/pt\/beber-verb\?form=bebo$/);
  const notice = page.getByRole("status").filter({ hasText: "You searched for" });
  await expect(notice).toContainText("first-person singular present indicative of beber");
  await expect(notice.getByRole("link", { name: "View conjugations for bebo" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Conjugations" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mais-que-perfeito" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Learn about the Portuguese gerund" })).toBeVisible();
  await expect(page.getByText("bebendo", { exact: true })).toBeVisible();
  await expect(page.getByText("bebo").first()).toBeVisible();
});

test("both imperative cards explain why the eu form is absent", async ({ page }) => {
  await page.goto("/pt/beber-verb#conjugations-heading");
  await page.getByRole("tab", { name: /^Imperativo/ }).click();

  const panel = page.getByRole("tabpanel", { name: /^Imperativo/ });
  const euRows = panel.locator("dl > div").filter({
    has: page.locator("dt").getByText("eu", { exact: true }),
  });
  const buttonName = "Why there is no imperative form for eu";
  await expect(euRows).toHaveCount(2);
  await expect(panel.getByRole("button", { name: buttonName })).toHaveCount(2);

  for (const row of await euRows.all()) {
    await expect(row.locator("dd")).toHaveText("—");
    await row.getByRole("button", { name: buttonName }).click();
    const popup = page.getByRole("dialog", { name: "First-person singular imperative" });
    await expect(popup).toBeVisible();
    await expect(popup).toContainText("The imperative addresses a listener, so Portuguese has no imperative form for eu (I).");
    await page.keyboard.press("Escape");
    await expect(popup).toBeHidden();
  }
});

test("autocomplete opens a selected inflected form", async ({ page }) => {
  await page.goto("/");

  const search = page.getByRole("combobox", { name: "Search a word" });
  await search.fill("bebo");

  const option = page.getByRole("option").filter({ hasText: "bebo" });
  await expect(option).toHaveCount(1);
  await option.getByRole("button").click();

  await expect(page).toHaveURL(/\/pt\/beber-verb\?form=bebo$/);
  await expect(page.getByRole("heading", { name: "beber" })).toBeVisible();
});

test("autocomplete displays gender for noun suggestions", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("combobox", { name: "Search a word" }).fill("cas");

  const option = page.getByRole("option").filter({ hasText: "casa" }).first();
  await expect(option).toBeVisible();
  await expect(option.getByText("Feminine", { exact: true })).toBeVisible();
});

test("English verbs show principal parts instead of Portuguese mood tabs", async ({
  page,
}) => {
  await page.goto("/en/drink-verb");

  await expect(
    page.getByRole("heading", { name: "Conjugations" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Principal parts" }),
  ).toBeVisible();
  await expect(page.getByText("drinks", { exact: true })).toBeVisible();
  await expect(page.getByText("drank", { exact: true })).toBeVisible();
  await expect(page.getByText("drunk", { exact: true }).last()).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Learn about the Portuguese infinitive" }),
  ).toHaveCount(0);
});

test("autocomplete keeps recovery guidance visible when suggestions fail", async ({
  page,
}) => {
  await page.route("**/api/suggest?**", async (route) => {
    await route.fulfill({ status: 500, json: { error: "Unavailable" } });
  });
  await page.goto("/");

  await page.getByRole("combobox", { name: "Search a word" }).fill("bebo");

  await expect(
    page.getByText("Suggestions are unavailable. Press Search to continue."),
  ).toBeVisible();
});

test("an ambiguity result can be opened as its intended lemma", async ({
  page,
}) => {
  await page.goto("/search?q=como");

  await expect(
    page.getByRole("heading", { name: "Choose the meaning for “como”." }),
  ).toBeVisible();

  const comerMatch = page.locator('a[href="/pt/comer-verb?form=como"]');
  await expect(comerMatch).toHaveCount(1);
  await expect(comerMatch.getByRole("heading", { name: "comer", exact: true })).toBeVisible();
  await expect(comerMatch.getByText("Root lemma", { exact: true })).toBeVisible();
  await expect(comerMatch.getByText("Matched form", { exact: true })).toBeVisible();
  await expect(comerMatch.getByText("First-person singular", { exact: true })).toBeVisible();
  await comerMatch.click();

  await expect(page).toHaveURL(/\/pt\/comer-verb\?form=como$/);
  await expect(page.getByRole("heading", { name: "comer" })).toBeVisible();
});
