import { expect, test } from "@playwright/test";
import type { SuggestionResponseItem } from "@/lib/search/suggestions";

test("search route redirects inflected forms to root lemma pages", async ({ page }) => {
  // The browser follows redirects emitted after rendering starts to stream.
  await page.goto("/search?q=bebo");

  await expect(page).toHaveURL(/\/pt\/beber-verb\?form=bebo$/);
  await expect(page.getByRole("heading", { name: "beber", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "View conjugations for bebo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Conjugations", exact: true })).toBeVisible();
});

test("plural aliases resolve to their singular root lemma", async ({ page }) => {
  await page.goto("/search?q=casas");

  await expect(page).toHaveURL(/\/pt\/casa-noun\?form=casas$/);
  await expect(page.getByRole("heading", { name: "casa", exact: true })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "You searched for" })).toContainText("plural form");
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

test("short suggestions include exact English translations and longer prefixes include translation matches", async ({ request }) => {
  const [exact, short, longer] = await Promise.all(
    ["as", "ho", "hou"].map((q) => request.get("/api/suggest", { params: { q } })),
  );
  await expect(exact).toBeOK();
  await expect(short).toBeOK();
  await expect(longer).toBeOK();

  expect(await exact.json()).toEqual(expect.arrayContaining([
    expect.objectContaining({ matchedTranslation: "as", kind: "translation" }),
  ]));
  const shortSuggestions = (await short.json()) as SuggestionResponseItem[];
  expect(shortSuggestions).toEqual(expect.arrayContaining([
    expect.objectContaining({ displayText: "house", kind: "lemma" }),
  ]));
  expect(shortSuggestions.filter((item) => item.kind === "translation").every(
    (item) => item.normalizedText === "ho",
  )).toBe(true);
  expect(await longer.json()).toEqual(expect.arrayContaining([
    expect.objectContaining({ matchedTranslation: "house", href: "/pt/casa-noun", kind: "translation" }),
  ]));
});

test("short and wildcard-like suggestions use literal prefixes", async ({ request }) => {
  for (const q of ["eb", "c%a", "c_a"]) {
    const response = await request.get("/api/suggest", { params: { q } });
    await expect(response).toBeOK();
    const suggestions = (await response.json()) as SuggestionResponseItem[];
    expect(suggestions.every((item) => item.normalizedText.startsWith(q))).toBe(true);
  }
});

test("suggest endpoint finds internal substrings and close typos", async ({ request }) => {
  for (const q of ["utocar", "autocarrp"]) {
    const response = await request.get("/api/suggest", { params: { q } });
    await expect(response).toBeOK();
    expect(await response.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ displayText: "autocarro", href: "/pt/autocarro-noun", kind: "lemma" }),
    ]));
  }
});

test("search handles case and surrounding punctuation consistently", async ({ page }) => {
  await page.goto(`/search?q=${encodeURIComponent("“BEBER!”")}`);

  await expect(page).toHaveURL(/\/pt\/beber-verb$/);
  await expect(page.getByRole("heading", { name: "beber", exact: true })).toBeVisible();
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

test("unknown entries render the friendly not-found page", async ({ page }) => {
  await page.goto("/pt/not-a-real-lemma");

  await expect(page.getByRole("heading", { name: "We could not find that dictionary entry." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Return to the dictionary" })).toHaveAttribute("href", "/");
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
});

test("lemma pages render translations and bilingual examples", async ({
  request,
}) => {
  const response = await request.get("/en/house-noun");

  await expect(response).toBeOK();

  const body = await response.text();
  expect(body).toMatch(/<h2\b[^>]*>Definitions<\/h2>/);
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
  expect(await brazilianResponse.text()).toContain("more common in Brazil");
  expect(await portugueseResponse.text()).toContain(
    "more common in Portugal",
  );
});

test("unknown searches render a useful no-results state", async ({
  request,
}) => {
  const response = await request.get("/search?q=zzzzzz");

  await expect(response).toBeOK();
  expect(await response.text()).toContain("No results for");
});
