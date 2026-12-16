import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const MAX_BYTES = 20 * 1024 * 1024;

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
  });
}

const IMAGE_MIME = new Set(
  [...ALLOWED_MIME].filter((t) => t.startsWith("image/"))
);

export function assertAllowedUpload(file: File) {
  if (!file || file.size === 0) throw new Error("Choose a file to upload");
  if (file.size > MAX_BYTES) throw new Error("File must be 20 MB or smaller");
  if (!ALLOWED_MIME.has(file.type)) {
    throw new Error("Only PDF and image files are allowed");
  }
}

export function assertAllowedImageUpload(file: File) {
  if (!file || file.size === 0) throw new Error("Choose an image to upload");
  if (file.size > MAX_BYTES) throw new Error("File must be 20 MB or smaller");
  if (!IMAGE_MIME.has(file.type)) {
    throw new Error("Only image files are allowed");
  }
}

export async function putClientInventoryItemPhotoObject(args: {
  orgId: string;
  clientCompanyId: string;
  itemId: string;
  file: File;
}): Promise<{ storageKey: string; mimeType: string; size: number }> {
  const { bucket } = r2Config();
  const safeName = args.file.name.replace(/[^\w.\-]+/g, "_").slice(0, 120);
  const storageKey = `${args.orgId}/client-inventory/${args.clientCompanyId}/${args.itemId}/catalog-${safeName}`;
  const body = Buffer.from(await args.file.arrayBuffer());

  await client().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      Body: body,
      ContentType: args.file.type || "application/octet-stream",
      ContentLength: body.length,
    })
  );

  return {
    storageKey,
    mimeType: args.file.type,
    size: body.length,
  };
}

export async function putReceivingPhotoObject(args: {
  orgId: string;
  receiptId: string;
  photoId: string;
  file: File;
}): Promise<{ storageKey: string; mimeType: string; size: number }> {
  const { bucket } = r2Config();
  const safeName = args.file.name.replace(/[^\w.\-]+/g, "_").slice(0, 120);
  const storageKey = `${args.orgId}/receiving/${args.receiptId}/${args.photoId}-${safeName}`;
  const body = Buffer.from(await args.file.arrayBuffer());

  await client().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      Body: body,
      ContentType: args.file.type || "application/octet-stream",
      ContentLength: body.length,
    })
  );

  return {
    storageKey,
    mimeType: args.file.type,
    size: body.length,
  };
}

export async function putJobObject(args: {
  orgId: string;
  jobId: string;
  documentId: string;
  file: File;
}): Promise<{ storageKey: string; mimeType: string; size: number }> {
  const { bucket } = r2Config();
  const safeName = args.file.name.replace(/[^\w.\-]+/g, "_").slice(0, 120);
  const storageKey = `${args.orgId}/jobs/${args.jobId}/${args.documentId}-${safeName}`;
  const body = Buffer.from(await args.file.arrayBuffer());

  await client().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      Body: body,
      ContentType: args.file.type || "application/octet-stream",
      ContentLength: body.length,
    })
  );

  return {
    storageKey,
    mimeType: args.file.type,
    size: body.length,
  };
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
  const { bucket } = r2Config();
  await client().send(
    new DeleteObjectCommand({ Bucket: bucket, Key: storageKey })
  );
}
