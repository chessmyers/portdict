import { createHash } from "node:crypto";

export const PRONUNCIATION_VERSION = "v2";
export const PRONUNCIATION_LOCALES = ["pt-BR", "pt-PT"] as const;
export type PronunciationLocale = (typeof PRONUNCIATION_LOCALES)[number];
export type PronunciationUrls = Readonly<Record<PronunciationLocale, string>>;

export const PRONUNCIATION_VOICES = {
  "pt-BR": "pt-BR-Wavenet-C",
  "pt-PT": "pt-PT-Wavenet-E",
} as const satisfies Record<PronunciationLocale, string>;

const CLIP_VERSIONS = {
  "pt-BR": "v2",
  "pt-PT": "v1",
} as const satisfies Record<PronunciationLocale, string>;

export function pronunciationObjectPrefix(locale: PronunciationLocale): string {
  return `${CLIP_VERSIONS[locale]}/${locale}/`;
}

export function normalizePronunciationSpelling(spelling: string): string {
  return spelling.trim().normalize("NFC");
}

export function pronunciationObjectKey(spelling: string, locale: PronunciationLocale): string {
  const hash = createHash("sha256").update(normalizePronunciationSpelling(spelling), "utf8").digest("hex");
  return `${pronunciationObjectPrefix(locale)}${hash}.mp3`;
}

export function getPronunciationUrls(spelling: string): PronunciationUrls {
  const origin = "https://audio.portdict.com";
  return {
    "pt-BR": `${origin}/${pronunciationObjectKey(spelling, "pt-BR")}`,
    "pt-PT": `${origin}/${pronunciationObjectKey(spelling, "pt-PT")}`,
  };
}
