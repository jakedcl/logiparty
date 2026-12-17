import { getObjectDownloadUrl, isStorageConfigured } from "@/lib/storage/r2";

/** Local demo catalog / receiving photos (Northline try demo when R2 is off). */
export function isDemoSeedStorageKey(storageKey: string): boolean {
  const key = storageKey.trim();
  return key.startsWith("seed/") || key.startsWith("/seed/");
}

export function demoSeedPublicUrl(storageKey: string): string {
  const trimmed = storageKey.trim();
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

/**
 * Signed URL for R2 objects, or a same-origin `/seed/...` path for demo fixtures.
 * Production tenants without seed keys keep the existing R2 flow.
 */
export async function resolveObjectDownloadUrl(
  storageKey: string
): Promise<string | null> {
  if (!storageKey) return null;
  if (isDemoSeedStorageKey(storageKey)) {
    return demoSeedPublicUrl(storageKey);
  }
  if (!isStorageConfigured()) return null;
  try {
    return await getObjectDownloadUrl(storageKey);
  } catch {
    return null;
  }
}