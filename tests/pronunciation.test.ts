import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getPronunciationUrls, pronunciationObjectKey } from "../lib/dictionary/pronunciation";
import { createWaveNetSynthesizer } from "../scripts/pronunciation/google";
import {
  planPronunciation,
  pronunciationTotals,
  readPronunciationManifest,
  writePronunciationManifest,
} from "../scripts/pronunciation/manifest";
import {
  RetryableSynthesisError,
  runPronunciation,
  verifyPronunciation,
  type PronunciationStore,
} from "../scripts/pronunciation/pipeline";
import { createR2Store } from "../scripts/pronunciation/r2";
import { fixtureDirectory, fixtureEntry } from "./helpers/import-fixtures";

const audio = Buffer.from("ID3-test-data");
const brazilKey = pronunciationObjectKey("bebo", "pt-BR");
const portugalKey = pronunciationObjectKey("bebo", "pt-PT");

test("builds stable locale paths and preserves accents and case", () => {
  assert.match(brazilKey, /^v2\/pt-BR\/[a-f0-9]{64}\.mp3$/);
  assert.equal(brazilKey.replace("v2/pt-BR/", "v1/pt-PT/"), portugalKey);
  assert.equal(pronunciationObjectKey(" avo\u0301 ", "pt-BR"), pronunciationObjectKey("avó", "pt-BR"));
  assert.notEqual(pronunciationObjectKey("avó", "pt-BR"), pronunciationObjectKey("avô", "pt-BR"));
  assert.notEqual(pronunciationObjectKey("bebo", "pt-BR"), pronunciationObjectKey("Bebo", "pt-BR"));
  assert.deepEqual(getPronunciationUrls("bebo"), {
    "pt-BR": `https://audio.portdict.com/${brazilKey}`,
    "pt-PT": `https://audio.portdict.com/${portugalKey}`,
  });
});

test("plans the validated shards with deduplication and optional entry selection", async (t) => {
  const verb = fixtureEntry("pt-beber-verb", "beber");
  verb.partOfSpeech = "VERB";
  delete verb.gender;
  verb.forms = [{ form: "bebo", formKind: "INFLECTION" }, { form: "internal alias" }];
  verb.conjugations = [
    { form: "bebo", mood: "indicative", tense: "present" },
    { form: "", mood: "imperative", tense: "affirmative", isDefective: true },
  ];
  const noun = fixtureEntry("pt-avó-noun", "avó");
  noun.forms = [
    { form: "avo\u0301", formKind: "SPELLING_VARIANT" },
    { form: "avô", formKind: "INFLECTION" },
  ];
  const english = fixtureEntry("en-house-noun", "house");
  english.language = "EN";
  const directory = await fixtureDirectory([verb, noun, english]);
  t.after(() => rm(directory, { recursive: true, force: true }));

  const manifest = await planPronunciation(directory, []);
  assert.deepEqual(manifest.spellings, ["avó", "avô", "beber", "bebo"]);
  assert.deepEqual(pronunciationTotals(manifest.spellings), {
    spellings: 4, clips: 8, characters: 30, estimatedSynthesisUsd: 0.00012,
  });
  const pilot = await planPronunciation(directory, ["pt-beber-verb"]);
  assert.deepEqual(pilot.spellings, ["beber", "bebo"]);
  assert.equal(pilot.sourceFingerprint, manifest.sourceFingerprint);
  await assert.rejects(planPronunciation(directory, ["en-house-noun"]), /Portuguese entry keys not found/);

  const file = path.join(directory, "output", "pilot.json");
  await writePronunciationManifest(file, pilot);
  assert.deepEqual(await readPronunciationManifest(file), pilot);
  await assert.rejects(writePronunciationManifest(file, pilot), { code: "EEXIST" });
  const mismatched = { ...pilot, voices: { ...pilot.voices, "pt-BR": "pt-BR-Wavenet-D" } };
  await writeFile(file, JSON.stringify(mismatched));
  await assert.rejects(readPronunciationManifest(file), /configured WaveNet voices/);
});

test("sends the approved voice IDs and MP3 configuration to Google", async () => {
  const request: typeof fetch = async (url, init) => {
    assert.equal(url, "https://texttospeech.googleapis.com/v1/text:synthesize");
    assert.equal(init?.method, "POST");
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("x-goog-user-project"), "test-project");
    assert.equal(headers.get("authorization"), "Bearer fake-token");
    requests.push(JSON.parse(String(init?.body)));
    return Response.json({ audioContent: audio.toString("base64") });
  };
  const requests: unknown[] = [];
  const synthesize = createWaveNetSynthesizer("test-project", request, {
    getRequestHeaders: async () => new Headers({ Authorization: "Bearer fake-token" }),
  });
  assert.deepEqual(await synthesize("bebo", "pt-BR"), audio);
  assert.deepEqual(await synthesize("bebo", "pt-PT"), audio);
  assert.deepEqual(requests, [
    { input: { text: "bebo" }, voice: { languageCode: "pt-BR", name: "pt-BR-Wavenet-C" }, audioConfig: { audioEncoding: "MP3" } },
    { input: { text: "bebo" }, voice: { languageCode: "pt-PT", name: "pt-PT-Wavenet-E" }, audioConfig: { audioEncoding: "MP3" } },
  ]);
});

test("paginates R2 listings and checks a concurrent conditional upload", async (t) => {
  t.mock.method(S3Client.prototype, "send", async (command: unknown) => {
    if (command instanceof ListObjectsV2Command) {
      if (command.input.Prefix === "v1/pt-PT/") {
        return { Contents: [{ Key: portugalKey, Size: audio.length }], IsTruncated: false };
      }
      assert.equal(command.input.Prefix, "v2/pt-BR/");
      if (command.input.ContinuationToken === "page-2") {
        return { IsTruncated: false };
      }
      return {
        Contents: [{ Key: brazilKey, Size: audio.length }],
        IsTruncated: true,
        NextContinuationToken: "page-2",
      };
    }
    if (command instanceof PutObjectCommand) {
      assert.equal(command.input.Key, brazilKey);
      assert.equal(command.input.IfNoneMatch, "*");
      assert.equal(command.input.ContentType, "audio/mpeg");
      assert.equal(command.input.CacheControl, "public, max-age=31536000, immutable");
      throw new S3ServiceException({ name: "PreconditionFailed", $fault: "client", $metadata: { httpStatusCode: 412 } });
    }
    if (command instanceof HeadObjectCommand) {
      assert.equal(command.input.Key, brazilKey);
      return { ContentLength: audio.length };
    }
    assert.fail("Unexpected S3 command");
  });
  const store = createR2Store({
    accountId: "a".repeat(32), bucket: "test-bucket", accessKeyId: "test-key", secretAccessKey: "test-secret",
  });
  assert.equal((await verifyPronunciation(["bebo"], store)).present, 2);
  assert.equal(await store.upload(brazilKey, audio), "existing");
});

function memoryStore(objects: Map<string, number>): PronunciationStore {
  return {
    async *list(prefix) {
      for (const [key, size] of objects) {
        if (key.startsWith(prefix)) yield { key, size };
      }
    },
    async upload(key, bytes) {
      objects.set(key, bytes.length);
      return "uploaded";
    },
  };
}

test("resumes after an upload failure using the staged MP3 instead of resynthesizing", async (t) => {
  const stageDirectory = await mkdtemp(path.join(os.tmpdir(), "pronunciation-stage-"));
  t.after(() => rm(stageDirectory, { recursive: true, force: true }));
  const objects = new Map([
    [portugalKey, audio.length],
    [brazilKey.replace("v2/pt-BR/", "v1/pt-BR/"), audio.length],
  ]);
  const store = memoryStore(objects);
  const options = { stageDirectory, requestsPerMinute: 500 };
  const interrupted = await runPronunciation(["bebo"], {
    ...store,
    async upload() { throw new Error("simulated upload failure"); },
  }, async () => audio, options);
  assert.match(interrupted.failure ?? "", /simulated upload failure/);
  assert.equal(interrupted.remaining, 1);
  assert.equal(interrupted.synthesized, 1);
  assert.deepEqual(await readFile(path.join(stageDirectory, brazilKey)), audio);

  const resumed = await runPronunciation(["bebo"], store, async () => assert.fail("Synthesized twice"), {
    ...options, maxCharacters: 0,
  });
  assert.equal(resumed.failure, undefined);
  assert.equal(resumed.remaining, 0);
  assert.equal(resumed.alreadyStored, 1);
  assert.equal(resumed.reusedStaged, 1);
  assert.equal(resumed.charactersAttempted, 0);
  assert.equal(objects.get(brazilKey), audio.length);
  await assert.rejects(readFile(path.join(stageDirectory, brazilKey)), { code: "ENOENT" });
});

test("counts failed synthesis attempts toward the cap before retrying", async () => {
  const store = memoryStore(new Map([[portugalKey, audio.length]]));
  let attempts = 0;
  const result = await runPronunciation(["bebo"], store, async () => {
    attempts++;
    throw new RetryableSynthesisError("HTTP 429");
  }, { stageDirectory: os.tmpdir(), requestsPerMinute: 500, maxCharacters: 4 });
  assert.equal(attempts, 1);
  assert.equal(result.charactersAttempted, 4);
  assert.equal(result.remaining, 1);
  assert.match(result.failure ?? "", /--max-characters limit/);
});

test("verification reports absent and empty clips separately", async () => {
  const store = memoryStore(new Map([[brazilKey, 0]]));
  assert.deepEqual(await verifyPronunciation(["bebo"], store), {
    expected: 2, present: 0, missing: 1, empty: 1,
    missingExamples: [portugalKey], emptyExamples: [brazilKey],
  });
  await assert.rejects(runPronunciation(["bebo"], store, async () => assert.fail("Synthesized with empty R2 objects"), {
    stageDirectory: os.tmpdir(), requestsPerMinute: 500,
  }), /empty clips/);
});
