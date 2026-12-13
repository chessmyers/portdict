import { expect, test } from "@playwright/test";

test.use({ javaScriptEnabled: false });

test("the homepage describes the dictionary and links directly to entries", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Portuguese–English Dictionary | PortDict");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Portuguese–English Dictionary",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /^https?:\/\/[^/?#]+\/?$/,
  );
  await expect(page.getByRole("link", { name: "casa (house)", exact: true })).toHaveAttribute(
    "href",
    "/pt/casa-noun",
  );
  await expect(page.getByRole("link", { name: "beber (to drink)", exact: true })).toHaveAttribute(
    "href",
    "/pt/beber-verb",
  );
  await expect(page.getByRole("link", { name: "bebo", exact: true })).toHaveAttribute(
    "href",
    "/search?q=bebo",
  );
});
