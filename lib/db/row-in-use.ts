/**
 * True when Postgres refused a delete because other rows still point at it.
 * Drizzle wraps the driver's error, so look through `cause`. 23503 is a foreign
 * key violation; newer Postgres versions report ON DELETE RESTRICT as 23001.
 */
export function isRowInUseError(error: unknown): boolean {
  for (let e = error; e && typeof e === "object"; e = (e as Error).cause) {
    const { code } = e as { code?: unknown };
    if (code === "23503" || code === "23001") return true;
  }
  return false;
}
