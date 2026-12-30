import { startDirectUpload } from "@/lib/actions/direct-upload";
import { DIRECT_UPLOAD_PREFIX } from "@/lib/storage/direct-upload-field";

/** Vercel's limit is 4.5 MB for the whole request; leave room for the rest. */
const MAX_REQUEST_FILE_BYTES = 4_000_000;

type UploadResult = { error: string } | void;

async function sendLargeFiles(formData: FormData): Promise<UploadResult> {
  const files = [...formData.entries()].filter(
    (entry): entry is [string, File] =>
      entry[1] instanceof File && entry[1].size > 0
  );
  const total = files.reduce((sum, [, file]) => sum + file.size, 0);
  if (total <= MAX_REQUEST_FILE_BYTES) return;

  for (const [field, file] of files) {
    const upload = await startDirectUpload(file.size);
    if ("error" in upload) return upload;
    // No content type: the server works it out from the bytes.
    const response = await fetch(upload.url, {
      method: "PUT",
      body: await file.arrayBuffer(),
    }).catch(() => null);
    if (!response?.ok) {
      return {
        error: "The upload didn’t finish. Check your connection and try again.",
      };
    }
    formData.set(
      field,
      DIRECT_UPLOAD_PREFIX +
        JSON.stringify({ key: upload.key, name: file.name, type: file.type })
    );
  }
}

/** Runs an upload action, sending files too big for one request ahead of it. */
export async function submitUpload(
  action: (formData: FormData) => Promise<UploadResult>,
  formData: FormData
): Promise<UploadResult> {
  return (await sendLargeFiles(formData)) ?? action(formData);
}
