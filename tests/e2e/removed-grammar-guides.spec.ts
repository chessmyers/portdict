import { expect, test } from "@playwright/test";

const removedSlugs = [
  "lemmas-and-forms",
  "gender-and-number",
  "parts-of-speech",
];

for (const width of [1280, 375]) {
  test(`reference navigation excludes removed guides at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.goto("/grammar/conjugation-tables");
    await page.getByRole("button", { name: width < 768 ? "Menu" : "Reference", exact: true }).press("Enter");
    const menu = page.locator('[data-slot="navigation-menu-content"]');

    await expect(page.locator('a[href="/guides/how-to-use-the-dictionary"]')).toHaveCount(0);

    for (const slug of removedSlugs) {
      await expect(page.locator(`a[href="/grammar/${slug}"]`)).toHaveCount(0);
    }

    for (const name of [
      "Conjugation Tables",
      "Irregular Verbs",
      "Brazilian vs. European Portuguese",
      "Word forms",
      "Contractions",
    ]) {
      await expect(menu.getByRole("link", { name, exact: true })).toBeVisible();
    }

    const footerLinks = page.getByRole("contentinfo")
      .getByRole("navigation", { name: "Reference", exact: true })
      .getByRole("link");
    const [menuItems, footerItems] = await Promise.all(
      [menu.locator('a[href^="/grammar/"]'), footerLinks].map((links) =>
        links.evaluateAll((elements) => elements.map((link) => ({
          label: link.textContent,
          href: link.getAttribute("href"),
        }))),
      ),
    );
    expect(footerItems).toEqual(menuItems.slice(0, 3));

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await menu.getByRole("link", { name: "Conjugation Tables", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Tabelas de conjugação", exact: true })).toBeVisible();
  });
}

test("removed dictionary usage guide returns 404", async ({ page }) => {
  const response = await page.goto("/guides/how-to-use-the-dictionary");

  expect(response?.status()).toBe(404);
});

for (const slug of removedSlugs) {
  test(`removed guide ${slug} returns 404`, async ({ page }) => {
    const response = await page.goto(`/grammar/${slug}`);

    expect(response?.status()).toBe(404);
  });
}
