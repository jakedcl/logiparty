export const WAREHOUSE_LOCATION_MAX_LENGTH = 120;

export function parseWarehouseLocation(
  raw: FormDataEntryValue | null | undefined
): string | null {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return null;
  if (trimmed.length > WAREHOUSE_LOCATION_MAX_LENGTH) {
    throw new Error(
      `Location must be at most ${WAREHOUSE_LOCATION_MAX_LENGTH} characters`
    );
  }
  return trimmed;
}