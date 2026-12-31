export function formatDocumentNumber(
  prefix: string,
  seq: number,
  year: number
): string {
  return `${prefix}-${year}-${String(seq).padStart(4, "0")}`;
}
