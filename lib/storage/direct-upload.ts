import { randomUUID } from "crypto";
import { MAX_UPLOAD_BYTES, UploadRejectedError } from "@/lib/storage/upload-check";
import { getUploadUrl, readObject } from "@/lib/storage/r2";
import { DIRECT_UPLOAD_PREFIX } from "@/lib/storage/direct-upload-field";

/**
 * Vercel refuses requests over 4.5 MB, so the browser sends big files straight
 * to R2 and the form carries a pointer instead (see send-large-files.ts). The
 * server then reads the file back and runs the same checks as a normal upload.
 *
 * Files wait under `incoming/`. An R2 lifecycle rule deletes them after a day.
 */

type Uploader = { id: string; orgId: string };

const folder = (user: Uploader) => `incoming/${user.orgId}/${user.id}/`;

/** One-time link that accepts exactly `size` bytes. */
export async function createDirectUpload(user: Uploader, size: number) {
  if (!Number.isInteger(size) || size <= 0 || size > MAX_UPLOAD_BYTES) {
    throw new UploadRejectedError("File must be 20 MB or smaller");
  }
  const key = `${folder(user)}${randomUUID()}`;
  return { key, url: await getUploadUrl(key, size) };
}

/** The file in a form field, however it was sent. Null when none was chosen. */
export async function readFormFile(
  formData: FormData,
  field: string,
  user: Uploader
): Promise<File | null> {
  const value = formData.get(field);
  if (value instanceof File) return value.size > 0 ? value : null;
  if (!value?.startsWith(DIRECT_UPLOAD_PREFIX)) return null;

  const { key, name, type } = JSON.parse(
    value.slice(DIRECT_UPLOAD_PREFIX.length)
  ) as Record<string, unknown>;
  // The browser sends the key back, so only this person's own uploads count.
  const own =
    typeof key === "string" &&
    key.startsWith(folder(user)) &&
    /^[0-9a-f-]{36}$/.test(key.slice(folder(user).length));
  if (!own) throw new Error("Forbidden");

  const bytes = await readObject(key, MAX_UPLOAD_BYTES);
  if (!bytes) {
    throw new UploadRejectedError("The upload didn’t finish. Try again.");
  }
  return new File([new Uint8Array(bytes)], String(name ?? "file"), {
    type: String(type ?? ""),
  });
}
