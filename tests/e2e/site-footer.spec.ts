import { expect, test } from "@playwright/test";
import { SITE_NAME } from "../../lib/site";

test("the shared footer stays off the homepage and fits other pages on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");

  await expect(page.getByRole("contentinfo")).toBeHidden();

  await page.goto("/grammar/conjugation-tables");

  const footer = page.getByRole("contentinfo");

  await expect(footer.getByRole("link", { name: "How to use", exact: true })).toHaveCount(0);

  await expect(footer).toBeVisible();
  await expect(footer.locator(".site-logo-light")).toBeVisible();
  await expect(footer.locator(".site-logo-dark")).toBeHidden();
  await expect(
    footer.getByRole("link", { name: `${SITE_NAME} home` }),
  ).toBeVisible();
  await expect(
    footer.getByRole("navigation", { name: "Explore" }),
  ).toBeVisible();
  await expect(
    footer.getByRole("navigation", { name: "Reference", exact: true })
      .getByRole("heading", { name: "Reference", exact: true }),
  ).toBeVisible();
  await expect(
    footer.getByRole("link", { name: "Dictionary search" }),
  ).toHaveAttribute("href", "/");
  await expect(
    footer.getByRole("link", { name: "Conjugation Tables" }),
  ).toHaveAttribute("href", "/grammar/conjugation-tables");

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  await page.getByRole("button", { name: "Switch to dark mode" }).click();

  for (const region of [page.getByRole("banner"), footer]) {
    await expect(region.locator(".site-logo-dark")).toBeVisible();
    await expect(region.locator(".site-logo-light")).toBeHidden();
    await region.locator(".site-logo-dark").scrollIntoViewIfNeeded();
    await expect.poll(() =>
      region.locator(".site-logo-dark").evaluate(
        (image: HTMLImageElement) =>
          image.complete &&
          image.naturalWidth >=
            Math.ceil(image.getBoundingClientRect().width * window.devicePixelRatio),
      ),
    ).toBe(true);
  }
});
