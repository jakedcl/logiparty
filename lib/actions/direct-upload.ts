"use server";

import { requireSession } from "@/lib/org/context";
import { createDirectUpload } from "@/lib/storage/direct-upload";
import { isStorageConfigured } from "@/lib/storage/r2";
import { UploadRejectedError } from "@/lib/storage/upload-check";

/**
 * Where the browser may send one large file. The form's own action still decides
 * whether this person may attach it.
 */
export async function startDirectUpload(
  size: number
): Promise<{ key: string; url: string } | { error: string }> {
  const { user } = await requireSession();
  if (!isStorageConfigured()) {
    return { error: "File uploads are not available right now." };
  }
  try {
    return await createDirectUpload(user, size);
  } catch (error) {
    if (error instanceof UploadRejectedError) return { error: error.message };
    throw error;
  }
}
