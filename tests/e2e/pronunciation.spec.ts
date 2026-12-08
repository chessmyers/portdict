import { expect, test } from "@playwright/test";
import { getPronunciationUrls } from "../../lib/dictionary/pronunciation";

const origin = "https://audio.portdict.com/";
const audioRoute = `${origin}**`;
const brazilPlay = "Play Brazilian Portuguese pronunciation of beber";
const brazilStop = "Stop Brazilian Portuguese pronunciation of beber";
const portugalPlay = "Play European Portuguese pronunciation of beber";
const portugalStop = "Stop European Portuguese pronunciation of beber";

// A short, silent PCM clip exercises the browser's real playback and ended event.
const sampleRate = 8000;
const bytesPerSample = 2;
const dataSize = 3 * sampleRate * bytesPerSample;
const clip = Buffer.alloc(44 + dataSize);
clip.write("RIFF", 0);
clip.writeUInt32LE(clip.length - 8, 4);
clip.write("WAVEfmt ", 8);
clip.writeUInt32LE(16, 16);
clip.writeUInt16LE(1, 20);
clip.writeUInt16LE(1, 22);
clip.writeUInt32LE(sampleRate, 24);
clip.writeUInt32LE(sampleRate * bytesPerSample, 28);
clip.writeUInt16LE(bytesPerSample, 32);
clip.writeUInt16LE(bytesPerSample * 8, 34);
clip.write("data", 36);
clip.writeUInt32LE(dataSize, 40);

const audioResponse = {
  body: clip,
  contentType: "audio/wav",
  headers: { "cache-control": "no-store" },
};

test("pronunciation loads on demand, stops, replays, and switches accents", async ({ page }) => {
  const urls = getPronunciationUrls("beber");
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith(origin)) requests.push(request.url());
  });
  await page.route(audioRoute, (route) => route.fulfill(audioResponse));
  await page.goto("/pt/beber-verb");

  const playBR = page.getByRole("button", { name: brazilPlay, exact: true });
  const stopBR = page.getByRole("button", { name: brazilStop, exact: true });
  const playPT = page.getByRole("button", { name: portugalPlay, exact: true });
  const stopPT = page.getByRole("button", { name: portugalStop, exact: true });
  await expect(playBR).toBeVisible();
  await expect(playPT).toBeVisible();
  expect(requests).toEqual([]);

  await Promise.all([
    page.waitForRequest(urls["pt-BR"]),
    playBR.press("Enter"),
  ]);
  await expect(stopBR).toBeFocused();
  await stopBR.click();
  await expect(playBR).toBeVisible();

  await Promise.all([
    page.waitForRequest(urls["pt-BR"]),
    playBR.click(),
  ]);
  await expect(stopBR).toBeVisible();
  await Promise.all([
    page.waitForRequest(urls["pt-PT"]),
    playPT.click(),
  ]);
  await expect(playBR).toBeVisible();
  await expect(stopPT).toBeVisible();
  await expect(playPT).toBeVisible({ timeout: 10_000 });
  expect(requests).toEqual([urls["pt-BR"], urls["pt-BR"], urls["pt-PT"]]);
});

test("unavailable pronunciation resets the button and can be retried", async ({ page }) => {
  let fail = true;
  await page.route(getPronunciationUrls("beber")["pt-BR"], (route) =>
    route.fulfill(fail ? { status: 404, headers: { "cache-control": "no-store" } } : audioResponse),
  );
  await page.goto("/pt/beber-verb");
  const play = page.getByRole("button", { name: brazilPlay, exact: true });
  const alert = page.getByText("BR unavailable", { exact: true });

  await play.click();
  await expect(alert).toHaveRole("alert");
  await expect(play).toBeVisible();

  fail = false;
  await play.click();
  const stop = page.getByRole("button", { name: brazilStop, exact: true });
  await expect(stop).toBeVisible();
  await expect(alert).toHaveCount(0);
  await stop.click();
  await expect(play).toBeVisible();
});

test("the pronunciation guide plays both accents for Brasil and Portugal", async ({ page }) => {
  await page.route(audioRoute, (route) => route.fulfill(audioResponse));
  await page.addInitScript(() => {
    const played = new Set<string>();
    Reflect.set(window, "playedPronunciations", played);
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = async function () {
      await play.call(this);
      played.add(this.currentSrc);
    };
  });
  await page.goto("/grammar/pronunciation#word-pronunciation-table");

  const table = page.getByRole("table").last();
  const accents = [
    { column: 1, locale: "pt-PT", label: "European Portuguese" },
    { column: 2, locale: "pt-BR", label: "Brazilian Portuguese" },
  ] as const;
  for (const word of ["Brasil", "Portugal"]) {
    const row = table.getByRole("row").filter({
      has: page.getByText(word, { exact: true }),
    });
    await expect(row.getByRole("button", { name: /^Play / })).toHaveCount(2);
    for (const { column, locale, label } of accents) {
      const button = row.getByRole("cell").nth(column).getByRole("button", {
        name: `Play ${label} pronunciation of ${word}`,
      });
      await button.click();
      const clipUrl = getPronunciationUrls(word)[locale];
      await page.waitForFunction(
        (url) => Reflect.get(window, "playedPronunciations").has(url),
        clipUrl,
      );
      await expect(button).toBeVisible();
    }
  }
});

test("Portuguese forms open compact pronunciation popovers on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  const requests: string[] = [];
  await page.route(audioRoute, (route) => {
    requests.push(route.request().url());
    return route.fulfill(audioResponse);
  });
  await page.goto("/pt/beber-verb");
  const table = page.getByRole("tabpanel", { name: /^Indicativo/ });
  const bebo = table.getByRole("button", { name: "bebo pronunciation options" });
  const beboMenu = page.getByRole("dialog", { name: "Pronunciation for bebo" });
  await expect(bebo).toHaveCSS("text-decoration-style", "dotted");
  await expect(bebo).toHaveAttribute("aria-expanded", "false");
  await expect(beboMenu).toHaveCount(0);
  await bebo.press("Enter");
  await expect(beboMenu).toBeVisible();
  expect(requests).toEqual([]);
  expect(await beboMenu.evaluate((element) => {
    const { left, right } = element.getBoundingClientRect();
    return left >= 0 && right <= window.innerWidth;
  })).toBe(true);

  for (const [locale, accent] of [
    ["pt-BR", "Brazilian Portuguese"],
    ["pt-PT", "European Portuguese"],
  ] as const) {
    await Promise.all([
      page.waitForRequest(getPronunciationUrls("bebo")[locale]),
      beboMenu.getByRole("button", { name: `Play ${accent} pronunciation of bebo` }).click(),
    ]);
    await expect(beboMenu.getByRole("button", { name: `Stop ${accent} pronunciation of bebo` })).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(beboMenu).toHaveCount(0);
  await expect(bebo).toBeFocused();

  const infinitive = page.locator("header").getByRole("button", { name: "beber pronunciation options" });
  await infinitive.click();
  const infinitiveMenu = page.getByRole("dialog", { name: "Pronunciation for beber" });
  await expect(infinitiveMenu.getByRole("button", { name: /^Play / })).toHaveText(["BR", "PT"]);
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: /^Imperativo/ }).click();
  const firstPersonRows = page.getByRole("tabpanel", { name: /^Imperativo/ })
    .locator("dl > div").filter({ has: page.locator("dt").getByText("eu", { exact: true }) });
  await expect(firstPersonRows).toHaveCount(2);
  await expect(firstPersonRows.getByRole("button", { name: /pronunciation/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await page.goto("/pt/casa-noun?form=casas");
  const forms = page.getByRole("region", { name: "Word forms" });
  await forms.getByRole("button", { name: "casas pronunciation options" }).click();
  const casasMenu = page.getByRole("dialog", { name: "Pronunciation for casas" });
  await expect(casasMenu.getByRole("button", { name: /^Play / })).toHaveText(["BR", "PT"]);
  await page.getByRole("heading", { name: "casa", exact: true }).click();
  await expect(casasMenu).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await page.goto("/en/drink-verb");
  await expect(page.getByRole("heading", { name: "drink", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Portuguese pronunciation|pronunciation options/ })).toHaveCount(0);
});
