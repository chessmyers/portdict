import { GoogleAuth } from "google-auth-library";
import { PRONUNCIATION_VOICES } from "../../lib/dictionary/pronunciation";
import { RetryableSynthesisError, type Synthesizer } from "./pipeline";

const SYNTHESIS_URL = "https://texttospeech.googleapis.com/v1/text:synthesize";

function retryAfterMilliseconds(value: string | null): number {
  if (!value) return 0;
  const milliseconds = /^\d+$/.test(value) ? Number(value) * 1_000 : Date.parse(value) - Date.now();
  return Number.isFinite(milliseconds) ? Math.min(2_147_483_647, Math.max(0, milliseconds)) : 0;
}

export function createWaveNetSynthesizer(
  projectId: string,
  request: typeof fetch = fetch,
  auth: Pick<GoogleAuth, "getRequestHeaders"> = new GoogleAuth({
    projectId,
    scopes: ["https://www.googleapis.com/auth/cloud-platform"],
  }),
): Synthesizer {
  return async (spelling, locale) => {
    let headers: Headers;
    try {
      headers = new Headers(await auth.getRequestHeaders(SYNTHESIS_URL));
    } catch (error) {
      throw new Error("Could not get Google Application Default Credentials. Check `gcloud auth application-default login`.", { cause: error });
    }
    headers.set("Content-Type", "application/json");
    headers.set("x-goog-user-project", projectId);

    let response: Response;
    try {
      response = await request(SYNTHESIS_URL, {
        method: "POST",
        headers,
        signal: AbortSignal.timeout(30_000),
        body: JSON.stringify({
          input: { text: spelling },
          voice: { languageCode: locale, name: PRONUNCIATION_VOICES[locale] },
          audioConfig: { audioEncoding: "MP3" },
        }),
      });
    } catch {
      throw new RetryableSynthesisError("Google Cloud Text-to-Speech could not be reached or timed out.");
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      const message = `Google Cloud Text-to-Speech returned HTTP ${response.status} for ${PRONUNCIATION_VOICES[locale]}.`;
      if (response.status === 408 || response.status === 429 || response.status >= 500) {
        throw new RetryableSynthesisError(message, retryAfterMilliseconds(response.headers.get("Retry-After")));
      }
      throw new Error(message);
    }

    let result: { audioContent?: unknown } | null;
    try {
      result = await response.json();
    } catch {
      throw new RetryableSynthesisError("The Google Cloud Text-to-Speech response could not be read.");
    }
    if (typeof result?.audioContent !== "string" || !result.audioContent) {
      throw new Error("Google Cloud Text-to-Speech returned no audioContent.");
    }
    return Buffer.from(result.audioContent, "base64");
  };
}
