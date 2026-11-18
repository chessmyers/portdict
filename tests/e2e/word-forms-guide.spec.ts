import { expect, test } from "@playwright/test";

const sections = [
  ["inflections", "Flexões"],
  ["diminutives", "Diminutivos"],
  ["augmentatives", "Aumentativos"],
  ["superlatives", "Superlativos"],
  ["spelling-variants", "Variantes ortográficas"],
  ["abbreviations", "Abreviaturas"],
] as const;

for (const width of [1280, 375]) {
  test(`Word forms is reachable from Reference at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.goto("/");
    await page.getByRole("button", { name: width < 768 ? "Menu" : "Reference", exact: true }).press("Enter");
    await page.locator('[data-slot="navigation-menu-content"]').getByRole("link", { name: "Word forms", exact: true }).click();
    await expect(page).toHaveURL(/\/grammar\/word-forms$/);
    await expect(page.getByRole("heading", { name: "Formas das palavras", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test(`all six word-form anchors are visible below the header at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    for (const [id, heading] of sections) {
      await page.goto(`/grammar/word-forms#${id}`);
      const title = page.locator(`#${id}`).getByRole("heading", { name: heading, exact: true });
      await expect(title).toBeInViewport();
      await expect(async () => {
        const titleBox = await title.boundingBox();
        const headerBox = await page.getByRole("banner").boundingBox();
        expect(titleBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height);
      }).toPass();
    }
  });

  test(`dictionary form labels navigate to their sections at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    for (const [id, heading] of sections.slice(0, 3)) {
      await page.goto("/pt/casa-noun");
      const forms = page.getByRole("region", { name: "Word forms", exact: true });
      const link = forms.locator(`dt a[href="/grammar/word-forms#${id}"]`);
      await expect(link).toHaveCount(1);
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/grammar/word-forms#${id}$`));
      await expect(page.locator(`#${id}`).getByRole("heading", { name: heading, exact: true })).toBeInViewport();
    }
  });
}
