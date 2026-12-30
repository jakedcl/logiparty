import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { readCheckedUpload } from "@/lib/storage/upload-check";

export {
  assertAllowedImageUpload,
  assertAllowedUpload,
} from "@/lib/storage/upload-check";

export function isStorageConfigured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME
  );
}

function r2Config() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error(
      "File storage is not configured. Add R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME."
    );
  }
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

function client() {
  const { accountId, accessKeyId, secretAccessKey } = r2Config();
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    // Otherwise signed upload links demand a checksum of an empty body.
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
}

type StoredObject = { storageKey: string; mimeType: string; size: number };

/** Every user upload goes through here, so the byte check can't be skipped. */
async function putUpload(storageKey: string, file: File): Promise<StoredObject> {
  const { bucket } = r2Config();
  const { body, mimeType } = await readCheckedUpload(file);

  await client().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      Body: body,
      ContentType: mimeType,
      ContentLength: body.length,
    })
  );

  return { storageKey, mimeType, size: body.length };
}

function safeFileName(file: File): string {
  return file.name.replace(/[^\w.\-]+/g, "_").slice(0, 120);
}

export async function putClientInventoryItemPhotoObject(args: {
  orgId: string;
  clientCompanyId: string;
  itemId: string;
  file: File;
}): Promise<StoredObject> {
  return putUpload(
    `${args.orgId}/client-inventory/${args.clientCompanyId}/${args.itemId}/catalog-${safeFileName(args.file)}`,
    args.file
  );
}

export async function putReceivingPhotoObject(args: {
  orgId: string;
  receiptId: string;
  photoId: string;
  file: File;
}): Promise<StoredObject> {
  return putUpload(
    `${args.orgId}/receiving/${args.receiptId}/${args.photoId}-${safeFileName(args.file)}`,
    args.file
  );
}

export async function putJobObject(args: {
  orgId: string;
  jobId: string;
  documentId: string;
  file: File;
}): Promise<StoredObject> {
  return putUpload(
    `${args.orgId}/jobs/${args.jobId}/${args.documentId}-${safeFileName(args.file)}`,
    args.file
  );
}

/** Link that lets a browser store exactly `size` bytes at this key. */
export async function getUploadUrl(
  storageKey: string,
  size: number
): Promise<string> {
  const { bucket } = r2Config();
  return getSignedUrl(
    client(),
    new PutObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      ContentLength: size,
    }),
    { expiresIn: 60 * 10, signableHeaders: new Set(["host", "content-length"]) }
  );
}

/** An object's bytes, or null when it isn't there. Refuses anything too big. */
export async function readObject(
  storageKey: string,
  maxBytes: number
): Promise<Uint8Array | null> {
  const { bucket } = r2Config();
  try {
    const { Body, ContentLength } = await client().send(
      new GetObjectCommand({ Bucket: bucket, Key: storageKey })
    );
    if (!Body || (ContentLength ?? Infinity) > maxBytes) return null;
    return await Body.transformToByteArray();
  } catch (error) {
    if (error instanceof NoSuchKey) return null;
    throw error;
  }
}

export async function getObjectDownloadUrl(storageKey: string): Promise<string> {
  const { bucket } = r2Config();
  return getSignedUrl(
    client(),
    new GetObjectCommand({ Bucket: bucket, Key: storageKey }),
    { expiresIn: 60 * 10 }
  );
}

export async function deleteJobObject(storageKey: string): Promise<void> {
  const key = storageKey.trim();
  if (key.startsWith("seed/") || key.startsWith("/seed/")) return;
  const { bucket } = r2Config();
  await client().send(
    new DeleteObjectCommand({ Bucket: bucket, Key: storageKey })
  );
}
