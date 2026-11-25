import { expect, test } from "@playwright/test";
import { getGuideByPath } from "../../lib/grammar/guides";

const path = "/grammar/conjugation-tables";

test.describe.configure({ mode: "default" });

test("regular conjugation tables cover the reference forms and highlight endings", async ({ page }) => {
  await page.goto(path);

  await expect(page).toHaveTitle("Conjugation Tables | PortDict.com");
  await expect(page.getByRole("heading", { name: "Tabelas de conjugação", exact: true })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/grammar\/conjugation-tables$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  const tables = page.getByRole("table");
  await expect(tables).toHaveCount(13);
  for (const table of await tables.all()) {
    await expect(table.getByRole("columnheader")).toHaveText([
      /Person|Addressee|Form/,
      "cantar (-ar)",
      "vender (-er)",
      "decidir (-ir)",
    ]);
  }

  const indicative = page.locator("#indicative").getByRole("table");
  await expect(indicative).toHaveCount(5);
  await expect(indicative.nth(0).getByRole("row").nth(1)).toHaveText("eucantovendodecido");
  await expect(indicative.nth(0).getByRole("row").nth(1).locator("strong")).toHaveText(["o", "o", "o"]);
  await expect(indicative.nth(1).getByRole("row").nth(4)).toHaveText("nóscantamosvendemosdecidimos");
  await expect(indicative.nth(3).getByRole("row").nth(4)).toHaveText("nóscantáramosvendêramosdecidíramos");
  await expect(indicative.nth(4).getByRole("row").nth(6)).toHaveText("vocês / eles / elascantarãovenderãodecidirão");
  await expect(page.locator("#indicative")).toContainText("nós cantámos");

  const subjunctive = page.locator("#subjunctive").getByRole("table");
  await expect(subjunctive).toHaveCount(3);
  await expect(subjunctive.nth(1).getByRole("row").nth(4)).toHaveText("nóscantássemosvendêssemosdecidíssemos");
  await expect(subjunctive.nth(2).getByRole("row").nth(5)).toHaveText("vóscantardesvenderdesdecidirdes");
  await expect(page.locator("#conditional").getByRole("row").nth(4)).toHaveText("nóscantaríamosvenderíamosdecidiríamos");

  const imperative = page.locator("#imperative").getByRole("table");
  await expect(imperative).toHaveCount(2);
  for (const table of await imperative.all()) {
    await expect(table.getByRole("row").nth(1)).toHaveText("eu———");
  }
  await expect(imperative.nth(0).getByRole("row").nth(2)).toHaveText("tucantavendedecide");
  await expect(imperative.nth(0).getByRole("row").nth(5)).toHaveText("vóscantaivendeidecidi");
  await expect(imperative.nth(1).getByRole("row").nth(2)).toHaveText("tunão cantesnão vendasnão decidas");
  await expect(imperative.nth(1).getByRole("row").nth(2).locator("strong")).toHaveText(["es", "as", "as"]);

  await expect(page.locator("#personal-infinitive").getByRole("row").nth(6)).toHaveText("vocês / eles / elascantaremvenderemdecidirem");
  await expect(page.locator("#other-forms").getByRole("row").nth(2)).toHaveText("Gerundcantandovendendodecidindo");
  await expect(page.locator("#other-forms").getByRole("row").nth(3)).toHaveText("Past participlecantadovendidodecidido");
  await expect(page.locator("#irregular-verbs").getByRole("link", { name: "20 common irregular verbs" })).toHaveAttribute("href", "/grammar/irregular-verbs");

  const jumps = page.getByRole("navigation", { name: "Conjugation table sections" });
  await jumps.getByRole("link", { name: "Irregular verbs" }).click();
  await expect(page).toHaveURL(/#irregular-verbs$/);
  await expect(page.locator("#irregular-verbs")).toBeInViewport();
  await jumps.getByRole("link", { name: "Defective verbs" }).click();
  await expect(page).toHaveURL(/#defective-verbs$/);
  const defectiveVerbs = page.locator("#defective-verbs");
  await expect(defectiveVerbs.getByRole("heading", { name: "Verbos defectivos" })).toBeInViewport();
  await expect(defectiveVerbs).toContainText("Choveu ontem.");
  await expect(defectiveVerbs).toContainText("Espero que ela recupere o dinheiro.");
  for (const link of await page.locator('main a[href^="/grammar/"]').all()) {
    const href = await link.getAttribute("href");
    const [guidePath, anchor] = href!.split("#");
    const guide = getGuideByPath(guidePath);
    expect(guide, href!).not.toBeNull();
    if (anchor) {
      expect(guide?.sections?.some((section) => section.id === anchor), href!).toBe(true);
    }
  }
});

for (const width of [1280, 375]) {
  test(`${width}px menu reaches conjugation tables and child guides link back`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.getByRole("button", { name: width >= 768 ? "Reference" : "Menu", exact: true }).click();
    const link = page.getByRole("link", { name: "Conjugation Tables", exact: true });
    await expect(link).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Verb conjugations", exact: true })).toHaveCount(0);
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Tabelas de conjugação", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toHaveText("Dictionary/Conjugation Tables");
    await page.getByRole("main").getByRole("link", { name: "Indicativo Indicative mood", exact: true }).click();
    await expect(page).toHaveURL(/\/grammar\/verb-conjugations\/indicative$/);
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Conjugation Tables" }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  });
}

for (const width of [1280, 375]) {
  for (const theme of ["light", "dark"] as const) {
    test(`${width}px ${theme} tables fit the page and scroll within their containers`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      for (const table of await page.getByRole("table").all()) {
        expect(await table.evaluate((element) => {
          const wrapper = element.parentElement!;
          return getComputedStyle(wrapper).overflowX === "auto"
            && wrapper.getBoundingClientRect().right <= window.innerWidth
            && [...element.querySelectorAll("td")].every((cell) => cell.scrollWidth <= cell.clientWidth);
        })).toBe(true);
      }
      await page.screenshot({ path: testInfo.outputPath(`${width}-${theme}.png`), fullPage: true });
    });
  }
}
