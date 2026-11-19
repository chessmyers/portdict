import { expect, test } from "@playwright/test";
import { getGuideByPath } from "../../lib/grammar/guides";

const path = "/grammar/contractions";

test("contractions renders the reference tables, usage guidance, and draft metadata", async ({ page }) => {
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Contractions | PortDict.com");
  await expect(page.getByRole("heading", { name: "Contrações", exact: true })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/grammar\/contractions$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toHaveText("Dictionary/Contractions");

  const articles = page.locator("#definite-articles");
  await expect(articles.getByRole("row").filter({ has: page.getByRole("cell", { name: "de", exact: true }) }))
    .toHaveText("dedodadosdas");
  await expect(articles.getByRole("row").filter({ has: page.getByRole("cell", { name: "a", exact: true }) }))
    .toHaveText("aaoàaosàs");
  await expect(articles).toContainText("combinations");

  const indefinite = page.locator("#indefinite-articles");
  await expect(indefinite.getByRole("cell", { name: "numa", exact: true })).toBeVisible();
  await expect(indefinite.getByRole("cell", { name: "dumas", exact: true })).toBeVisible();
  await expect(indefinite).toContainText("including in formal writing");

  await expect(page.locator("#demonstratives").getByRole("row").filter({
    has: page.getByRole("cell", { name: "aquele", exact: true }),
  }).getByRole("cell")).toHaveText(["aquele", "daquele", "naquele"]);
  await expect(page.locator("#demonstratives").getByRole("cell", { name: "nisso", exact: true })).toBeVisible();
  await expect(page.locator("#personal-pronouns").getByRole("cell", { name: "delas", exact: true })).toBeVisible();
  await expect(page.locator("#personal-pronouns")).toContainText("identify the owner");
  await expect(page.locator("#crase").getByRole("cell", { name: "àquilo", exact: true })).toBeVisible();
  await expect(page.locator("#crase")).toContainText("Comecei a estudar");
  await expect(page.locator("#informal-forms").getByRole("row").filter({
    has: page.getByRole("cell", { name: "para + o", exact: true }),
  })).toHaveText("para + opro");
  await expect(page.locator("#informal-forms")).toContainText("shortened para on its own");
  await expect(page.locator("#keeping-words-separate")).toContainText("antes de ele sair");
  await expect(page.locator("#keeping-words-separate")).toContainText("antes de o ônibus chegar");
  await expect(page.getByText("The book is on the table.", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ciberdúvidas: em um and num", exact: true }))
    .toHaveAttribute("href", "https://ciberduvidas.iscte-iul.pt/consultorio/perguntas/em-um--num/33375");
});

for (const width of [1280, 375]) {
  test(`Reference reaches contractions and section links clear the header at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/grammar/word-forms");
    await page.getByRole("button", { name: width < 768 ? "Menu" : "Reference", exact: true }).press("Enter");
    await page.locator('[data-slot="navigation-menu-content"]')
      .getByRole("link", { name: "Contractions", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Contrações", exact: true })).toBeVisible();

    const sections = getGuideByPath(path)?.sections;
    expect(sections).toBeDefined();
    for (const { id, titlePt } of sections!) {
      await page.getByRole("navigation", { name: "Contraction sections" })
        .locator(`a[href="#${id}"]`).click();
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      const heading = page.locator(`#${id}`).getByRole("heading", { name: titlePt, exact: true });
      await expect(heading).toBeInViewport();
      await expect(async () => {
        const headingBox = await heading.boundingBox();
        const headerBox = await page.getByRole("banner").boundingBox();
        expect(headingBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height);
      }).toPass();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`contractions tables fit ${width}px in ${colorScheme} mode`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      await page.screenshot({ path: testInfo.outputPath("page.png"), fullPage: true });

      for (const table of await page.getByRole("table").all()) {
        await table.scrollIntoViewIfNeeded();
        const bounds = await table.evaluate((element) => {
          const wrapper = element.parentElement!;
          const box = wrapper.getBoundingClientRect();
          return {
            left: box.left,
            right: box.right,
            viewport: window.innerWidth,
            overflowX: getComputedStyle(wrapper).overflowX,
            tableWidth: element.scrollWidth,
            wrapperWidth: wrapper.clientWidth,
          };
        });
        expect(bounds.left).toBeGreaterThanOrEqual(0);
        expect(bounds.right).toBeLessThanOrEqual(bounds.viewport);
        if (bounds.tableWidth > bounds.wrapperWidth) {
          expect(bounds.overflowX).toBe("auto");
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }
}
