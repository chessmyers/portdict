import { expect, test } from "@playwright/test";
import { SITE_NAME } from "../../lib/site";

test("the shared footer stays off the homepage and fits other pages on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");

  await expect(page.getByRole("contentinfo")).toBeHidden();

  await page.goto("/guides/how-to-use-the-dictionary");

  const footer = page.getByRole("contentinfo");

  await expect(footer).toBeVisible();
  await expect(
    footer.getByRole("link", { name: `${SITE_NAME} home` }),
  ).toBeVisible();
  await expect(
    footer.getByRole("navigation", { name: "Explore" }),
  ).toBeVisible();
  await expect(
    footer.getByRole("navigation", { name: "Learning resources" }),
  ).toBeVisible();
  await expect(
    footer.getByRole("link", { name: "Dictionary search" }),
  ).toHaveAttribute("href", "/");
  await expect(
    footer.getByRole("link", { name: "Verb conjugations" }),
  ).toHaveAttribute("href", "/grammar/verb-conjugations");

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
