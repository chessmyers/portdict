import { expect, test } from "@playwright/test";

test("search route redirects inflected forms to root lemma pages", async ({
  request,
}) => {
  const response = await request.get("/search?q=bebo");

  expect(response.url()).toMatch(/\/pt\/beber\?form=bebo$/);
  await expect(response).toBeOK();

  const body = await response.text();
  expect(body).toContain("You searched for");
  expect(body).toContain("Conjugations");
});

test("search route renders ambiguous results instead of redirecting", async ({
  request,
}) => {
  const response = await request.get("/search?q=como");

  await expect(response).toBeOK();

  const body = await response.text();
  expect(response.url()).toContain("/search?q=como");
  expect(body).toContain("Multiple matches");
  expect(body).toContain("Choose the meaning for");
  expect(body).toContain("comer");
});

test("suggest endpoint ranks bebo as an inflected beber suggestion", async ({
  request,
}) => {
  const response = await request.get("/api/suggest?q=beb&limit=5");

  await expect(response).toBeOK();

  const suggestions = (await response.json()) as Array<{
    displayText: string;
    href: string;
    kind: string;
    rootLemma: { text: string } | null;
  }>;

  expect(suggestions.length).toBeGreaterThan(0);
  expect(suggestions).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        displayText: "bebo",
        href: "/pt/beber?form=bebo",
        kind: "form",
        rootLemma: expect.objectContaining({ text: "beber" }),
      }),
    ]),
  );
});
