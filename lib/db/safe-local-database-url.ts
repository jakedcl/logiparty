/** Refuse remote / hosted DB URLs for destructive local-only workflows. */
export function isSafeLocalDatabaseUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (lower.includes("neon.tech")) return false;
  if (lower.includes("vercel-storage") || lower.includes("vercel.app")) {
    return false;
  }
  return true;
}