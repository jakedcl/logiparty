/** Upload rules shared by every path that stores a user's file. */

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

const ALLOWED_MIME = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/heic",
  "image/heif",
] as const;

export type AllowedMime = (typeof ALLOWED_MIME)[number];

/** A file the user can fix by choosing another one. Safe to show as-is. */
export class UploadRejectedError extends Error {}

function isAllowedMime(type: string): boolean {
  return (ALLOWED_MIME as readonly string[]).includes(type);
}

/** Fast check on size and the type the browser claims. Bytes are checked on store. */
export function assertAllowedUpload(file: File) {
  if (!file || file.size === 0) {
    throw new UploadRejectedError("Choose a file to upload");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadRejectedError("File must be 20 MB or smaller");
  }
  if (!isAllowedMime(file.type)) {
    throw new UploadRejectedError("Only PDF and image files are allowed");
  }
}

export function assertAllowedImageUpload(file: File) {
  if (!file || file.size === 0) {
    throw new UploadRejectedError("Choose an image to upload");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadRejectedError("File must be 20 MB or smaller");
  }
  if (!isAllowedMime(file.type) || !file.type.startsWith("image/")) {
    throw new UploadRejectedError("Only image files are allowed");
  }
}

const HEIC_BRANDS = ["heic", "heix", "heim", "heis", "hevc", "hevx", "hevm", "hevs"];
const HEIF_BRANDS = ["mif1", "msf1"];

/** HEIC/HEIF share a container with MP4 and AVIF; the brand list tells them apart. */
function detectHeif(bytes: Buffer): AllowedMime | null {
  if (bytes.length < 16 || bytes.toString("latin1", 4, 8) !== "ftyp") return null;
  const end = Math.min(bytes.readUInt32BE(0), bytes.length, 256);
  const brands = [bytes.toString("latin1", 8, 12)];
  // Bytes 12-16 are a version number, then the compatible brands.
  for (let i = 16; i + 4 <= end; i += 4) {
    brands.push(bytes.toString("latin1", i, i + 4));
  }
  if (brands.some((b) => b === "avif" || b === "avis")) return null;
  if (brands.some((b) => HEIC_BRANDS.includes(b))) return "image/heic";
  if (brands.some((b) => HEIF_BRANDS.includes(b))) return "image/heif";
  return null;
}

/** The allowed type these bytes really are, or null. */
export function detectMimeType(bytes: Buffer): AllowedMime | null {
  const ascii = (start: number, end: number) =>
    bytes.toString("latin1", start, end);

  if (bytes.length >= 3 && bytes.readUIntBE(0, 3) === 0xffd8ff) {
    return "image/jpeg";
  }
  if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  // Some PDF writers put a byte-order mark or blank lines before the header.
  if (/^(?:\xef\xbb\xbf)?\s*%PDF-/.test(ascii(0, 64))) return "application/pdf";
  return detectHeif(bytes);
}

/** Read a file and return its bytes with the type they really are. */
export async function readCheckedUpload(
  file: File
): Promise<{ body: Buffer; mimeType: AllowedMime }> {
  assertAllowedUpload(file);
  const body = Buffer.from(await file.arrayBuffer());
  const mimeType = detectMimeType(body);
  if (!mimeType) {
    throw new UploadRejectedError(
      "This file is damaged or isn’t really a PDF or image. Try saving it again as a PDF, JPG or PNG."
    );
  }
  // Image-only forms check the claimed type, so a PDF can't pass as a photo.
  if (file.type.startsWith("image/") && !mimeType.startsWith("image/")) {
    throw new UploadRejectedError(
      "This file is named as an image but is really a PDF. Choose a photo instead."
    );
  }
  return { body, mimeType };
}
