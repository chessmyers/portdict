import { expect, test } from "@playwright/test";

test("search route redirects inflected forms to root lemma pages", async ({
  request,
}) => {
  const response = await request.get("/search?q=bebo");

  expect(response.url()).toMatch(/\/pt\/beber-verb\?form=bebo$/);
  await expect(response).toBeOK();

  const body = await response.text();
  expect(body).toContain("You searched for");
  expect(body).toContain("Conjugations");
});

test("plural aliases resolve to their singular root lemma", async ({
  request,
}) => {
  const response = await request.get("/search?q=casas");

  await expect(response).toBeOK();
  expect(response.url()).toMatch(/\/pt\/casa-noun\?form=casas$/);
  expect(await response.text()).toContain("plural form");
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
        href: "/pt/beber-verb?form=bebo",
        kind: "form",
        rootLemma: expect.objectContaining({ text: "beber" }),
      }),
    ]),
  );
});

test("suggest endpoint includes a lemma's gender", async ({ request }) => {
  const response = await request.get("/api/suggest?q=cas&limit=5");

  await expect(response).toBeOK();

  const suggestions = (await response.json()) as Array<{
    displayText: string;
    gender: string | null;
  }>;

  expect(suggestions).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        displayText: "casa",
        gender: "FEMININE",
      }),
    ]),
  );
});

test("search handles case and surrounding punctuation consistently", async ({
  request,
}) => {
  const response = await request.get("/search?q=%E2%80%9CBEBER!%E2%80%9D");

  await expect(response).toBeOK();
  expect(response.url()).toMatch(/\/pt\/beber-verb$/);
});

test("very long searches are rejected with a friendly page", async ({
  request,
}) => {
  const query = "a".repeat(101);
  const response = await request.get(`/search?q=${query}`);

  await expect(response).toBeOK();
  expect(await response.text()).toContain(
    "Searches must be 100 characters or fewer.",
  );
});

test("suggest endpoint validates long queries and invalid limits", async ({
  request,
}) => {
  const longResponse = await request.get(
    `/api/suggest?q=${"a".repeat(101)}`,
  );
  const invalidLimitResponse = await request.get(
    "/api/suggest?q=beb&limit=5oops",
  );

  expect(longResponse.status()).toBe(400);
  expect(await longResponse.json()).toEqual({
    error: "Searches must be 100 characters or fewer.",
  });
  expect(invalidLimitResponse.status()).toBe(400);
  expect(await invalidLimitResponse.json()).toEqual({
    error: "Limit must be a whole number from 1 to 10.",
  });
});

test("unknown entries render the friendly not-found page", async ({ request }) => {
  const response = await request.get("/pt/not-a-real-lemma");

  expect(response.status()).toBe(404);
  expect(await response.text()).toContain(
    "We could not find that dictionary entry.",
  );
});

test("lemma pages render translations and bilingual examples", async ({
  request,
}) => {
  const response = await request.get("/en/house-noun");

  await expect(response).toBeOK();

  const body = await response.text();
  expect(body).toContain("Definitions and translations");
  expect(body).toContain("casa");
  expect(body).toContain("A casa fica perto da escola.");
  expect(body).toContain("The house is near the school.");
});

test("regional lemma pages render their usage badges", async ({ request }) => {
  const [brazilianResponse, portugueseResponse] = await Promise.all([
    request.get("/pt/onibus-noun"),
    request.get("/pt/autocarro-noun"),
  ]);

  await expect(brazilianResponse).toBeOK();
  await expect(portugueseResponse).toBeOK();
  expect(await brazilianResponse.text()).toContain("More common in Brazil");
  expect(await portugueseResponse.text()).toContain(
    "More common in Portugal",
  );
});

test("unknown searches render a useful no-results state", async ({
  request,
}) => {
  const response = await request.get("/search?q=zzzzzz");

  await expect(response).toBeOK();
  expect(await response.text()).toContain("No results for");
});
