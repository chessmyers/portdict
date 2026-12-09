import { expect, test } from "@playwright/test";
import { COMMON_IRREGULAR_VERBS, getIrregularVerbHref } from "../../lib/grammar/irregular-verbs";

const path = "/grammar/irregular-verbs";

for (const width of [1280, 375]) {
  for (const theme of ["light", "dark"] as const) {
    test(`${width}px ${theme} irregular verbs navigation, filtering, and conjugation links`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/");
      await page.getByRole("button", { name: width >= 768 ? "Reference" : "Menu", exact: true }).click();
      await page.getByRole("link", { name: "Irregular Verbs", exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page).toHaveTitle("Irregular Verbs | PortDict.com");
      await expect(page.getByRole("heading", { name: "Verbos irregulares", exact: true })).toBeVisible();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${path}$`));
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const results = page.getByRole("list", { name: "Common irregular verbs" });
      await expect(results.getByRole("listitem")).toHaveCount(20);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`${width}-${theme}.png`), fullPage: true });

      const search = page.getByRole("searchbox", { name: "Find a verb" });
      await search.fill("SLEEP");
      await expect(results.getByRole("heading")).toHaveText(["dormir"]);
      await expect(page.getByRole("status")).toHaveText("1 of 20 verbs");
      await search.fill("no-such-verb");
      await expect(results.getByRole("listitem")).toHaveCount(0);
      await expect(page.getByText("No verbs match your search.", { exact: false })).toBeVisible();
      await search.fill("");
      await expect(results.getByRole("listitem")).toHaveCount(20);
      await search.fill("POR");
      await expect(results.getByRole("heading")).toHaveText(["pôr"]);
      await search.press("Tab");
      const conjugations = page.getByRole("link", { name: "View conjugations for pôr" });
      await expect(conjugations).toBeFocused();
      await expect(conjugations).toHaveAttribute("href", "/pt/p%C3%B4r-verb#conjugations-heading");
      await conjugations.press("Enter");
      await expect(page.locator("#conjugations-heading")).toBeVisible();
      await expect(page.locator("#conjugations-heading")).toBeInViewport();
    });
  }
}

test("tables introduce the irregular list and its breadcrumb links back", async ({ page }) => {
  await page.goto("/grammar/conjugation-tables#irregular-verbs");
  await page.locator("#irregular-verbs").getByRole("link", { name: "20 common irregular verbs" }).click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  const parent = page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Conjugation Tables" });
  await expect(parent).toHaveAttribute("href", "/grammar/conjugation-tables");
  await parent.click();
  await expect(page).toHaveURL((url) => url.pathname === "/grammar/conjugation-tables");
  await expect(page.getByRole("heading", { name: "Tabelas de conjugação", exact: true })).toBeVisible();
});

test("every curated verb has a working dictionary conjugation destination", async ({ request }) => {
  for (const verb of COMMON_IRREGULAR_VERBS) {
    const response = await request.get(getIrregularVerbHref(verb).split("#")[0]);
    await expect(response, verb.text).toBeOK();
    expect(await response.text(), verb.text).toContain('id="conjugations-heading"');
  }
});

test("the full list is server rendered without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(path);
    await expect(page.getByRole("list", { name: "Common irregular verbs" }).getByRole("listitem")).toHaveCount(20);
  } finally {
    await context.close();
  }
});
