import { expect, test } from "@playwright/test";

test("searching bebo lands on beber with form notice and conjugations", async ({
  page,
}) => {
  await page.goto("/");

  await page.getByRole("combobox", { name: "Search a word" }).fill("bebo");
  await page.getByRole("button", { name: "Search" }).click();

  await expect(page).toHaveURL(/\/pt\/beber\?form=bebo$/);
  await expect(
    page.getByText(
      /You searched for .bebo., first-person singular present indicative of .beber./,
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Conjugations" }),
  ).toBeVisible();
  await expect(page.getByText("bebo").first()).toBeVisible();
});
