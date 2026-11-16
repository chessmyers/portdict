import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";

// Render the real server component with the app's styles and fonts, without
// adding a fixture route or requiring dictionary records in the database.
// Playwright transforms JSX for its own component runner. Use tsx to render
// standard React elements in a separate process instead.
const fixtureCards = execFileSync(process.execPath, [
  "--import", "tsx", "tests/helpers/render-match-card-fixtures.ts",
], { encoding: "utf8" });
const suggestionCards = execFileSync(process.execPath, [
  "--import", "tsx", "tests/helpers/render-match-card-fixtures.ts", "--suggestions",
], { encoding: "utf8" });

for (const [kind, markup] of [["match", fixtureCards], ["suggestion", suggestionCards]]) {
  for (const theme of ["light", "dark"] as const) {
    for (const width of [320, 375, 1280]) {
      test(`${kind} cards fit ${width}px in ${theme} mode`, async ({ page, request }, testInfo) => {
        const response = await request.get("/");
        expect(response.ok()).toBeTruthy();
        const home = await response.text();
        const htmlTag = home.match(/<html\b[^>]*>/)?.[0];
        const styles = home.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)?.join("");
        expect(htmlTag).toBeTruthy();
        expect(styles).toBeTruthy();

        await page.route("**/__match-card-fixtures", (route) => route.fulfill({
          contentType: "text/html; charset=utf-8",
          body: `<!doctype html>${htmlTag}<head><meta name="viewport" content="width=device-width, initial-scale=1">${styles}</head><body>${markup}<script>document.documentElement.dataset.theme = "${theme}";</script></body></html>`,
        }));
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/__match-card-fixtures");
        await page.evaluate(() => document.fonts.ready);

        const cards = page.getByRole("link");
        await expect(cards).toHaveCount(10);
        await expect(cards.first().getByRole("heading", { name: "comer" })).toBeVisible();
        if (kind === "suggestion") {
          await expect(cards.first().getByText("Suggested root lemma", { exact: true })).toBeVisible();
          await expect(cards.first().getByText("Suggested form", { exact: true })).toBeVisible();
          await expect(page.getByText("Matched entry", { exact: true })).toHaveCount(0);
          await expect(page.getByText("Matched form", { exact: true })).toHaveCount(0);
        } else {
          await expect(cards.first().getByText("First-person singular", { exact: true })).toBeVisible();
        }
        await expect(cards.nth(1).getByText("casas", { exact: true })).toBeVisible();
        await expect(cards.nth(2).getByText("bonitos / bonitas", { exact: true })).toBeVisible();

        expect(await page.evaluate(() =>
          document.documentElement.scrollWidth <= window.innerWidth,
        )).toBeTruthy();

        for (const card of await cards.all()) {
          const panels = card.locator(":scope > div");
          const left = await panels.nth(0).boundingBox();
          const right = await panels.nth(1).boundingBox();
          expect(left).not.toBeNull();
          expect(right).not.toBeNull();
          if (width < 640) expect(right!.y).toBeGreaterThan(left!.y);
          else expect(right!.y).toBe(left!.y);
          expect(await card.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBeTruthy();
        }

        const font = await cards.first().getByRole("heading").evaluate((element) => getComputedStyle(element).fontFamily);
        expect(font).toContain("Fraunces");
        await page.keyboard.press("Tab");
        await expect(cards.first()).toBeFocused();
        expect(await cards.first().evaluate((element) => getComputedStyle(element).outlineStyle)).toBe("solid");
        expect(await cards.first().getAttribute("href")).toBe("/pt/comer-verb?form=como");

        await page.screenshot({ path: testInfo.outputPath(`${kind}-cards-${theme}-${width}.png`), fullPage: true });
      });
    }
  }
}
