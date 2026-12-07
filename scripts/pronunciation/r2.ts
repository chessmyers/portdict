import { createHash } from "node:crypto";
import {
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import type { PronunciationStore } from "./pipeline";

type R2Options = {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

function r2Error(operation: string, error: unknown): Error {
  const httpStatus = error instanceof S3ServiceException ? error.$metadata.httpStatusCode : undefined;
  const name = error instanceof Error ? error.name : "Unknown error";
  const details = httpStatus ? `HTTP ${httpStatus}, ${name}` : name;
  return new Error(`Cloudflare R2 could not ${operation} (${details}).`, { cause: error });
}

export function createR2Store({ accountId, bucket, accessKeyId, secretAccessKey }: R2Options): PronunciationStore {
  if (!/^[a-f0-9]{32}$/i.test(accountId)) throw new Error("R2_ACCOUNT_ID must be the Cloudflare account ID.");
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
    maxAttempts: 4,
    requestChecksumCalculation: "WHEN_REQUIRED",
  });

  return {
    async *list(prefix) {
      let continuationToken: string | undefined;
      for (;;) {
        const command = new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: continuationToken });
        const page = await client.send(command, { abortSignal: AbortSignal.timeout(60_000) }).catch((error: unknown) => {
          throw r2Error(`list objects in ${bucket}`, error);
        });
        for (const object of page.Contents ?? []) {
          if (object.Key === undefined || object.Size === undefined) throw new Error("R2 returned an incomplete object listing.");
          yield { key: object.Key, size: object.Size };
        }
        if (!page.IsTruncated) return;
        if (!page.NextContinuationToken || page.NextContinuationToken === continuationToken) {
          throw new Error("R2 returned an invalid continuation token for its object listing.");
        }
        continuationToken = page.NextContinuationToken;
      }
    },

    async upload(key, audio) {
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: audio,
        ContentLength: audio.length,
        ContentMD5: createHash("md5").update(audio).digest("base64"),
        ContentType: "audio/mpeg",
        CacheControl: "public, max-age=31536000, immutable",
        IfNoneMatch: "*",
      });
      try {
        await client.send(command, { abortSignal: AbortSignal.timeout(60_000) });
        return "uploaded";
      } catch (error) {
        if (!(error instanceof S3ServiceException) || error.$metadata.httpStatusCode !== 412) {
          throw r2Error(`upload ${key}`, error);
        }
      }

      // A different runner, or one of this upload's retries, already created the object.
      const existing = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }), {
        abortSignal: AbortSignal.timeout(60_000),
      }).catch((error: unknown) => {
        throw r2Error(`check the existing object ${key}`, error);
      });
      if (!existing.ContentLength) throw new Error(`R2 already contains an empty object at ${key}.`);
      return "existing";
    },
  };
}
