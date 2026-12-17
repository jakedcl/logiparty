import { isSafeLocalDatabaseUrl } from "./safe-local-database-url";

/** Plain local Postgres (TCP), not Neon HTTP/WebSocket. */
export function isLocalPostgresDatabaseUrl(url: string): boolean {
  if (!isSafeLocalDatabaseUrl(url)) return false;
  if (url.includes("neon.tech")) return false;
  return /localhost|127\.0\.0\.1/.test(url);
}