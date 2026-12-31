import { csvEscape } from "@/lib/commercial/invoice-export-csv";
import { formatJobDateTime } from "@/lib/format/date";

export type PortalInventoryReportRow = {
  sku: string;
  name: string;
  totalQuantity: number;
  warehouseLocation: string | null;
  photoStorageKey: string | null;
  createdAt: Date;
};

const HEADERS = [
  "SKU",
  "Item Name",
  "Quantity",
  "Warehouse Location",
  "Has Photo",
  "Updated At",
] as const;

/** Neutralize spreadsheet formula injection (=, +, -, @, tab, CR). */
export function csvCell(value: string): string {
  let safe = value;
  if (/^[=+\-@\t\r]/.test(safe)) {
    safe = `'${safe}`;
  }
  return csvEscape(safe);
}

export function formatWarehouseLocationForCsv(
  location: string | null | undefined
): string {
  const trimmed = location?.trim();
  return trimmed ?? "";
}

export function formatHasPhoto(photoStorageKey: string | null | undefined): string {
  return photoStorageKey?.trim() ? "Yes" : "No";
}

export function formatPortalInventoryUpdatedAt(date: Date, timeZone: string): string {
  return formatJobDateTime(date, timeZone);
}

export function buildPortalInventoryReportCsv(
  rows: PortalInventoryReportRow[],
  timeZone: string
): string {
  const lines = [HEADERS.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.sku,
        row.name,
        String(row.totalQuantity),
        formatWarehouseLocationForCsv(row.warehouseLocation),
        formatHasPhoto(row.photoStorageKey),
        formatPortalInventoryUpdatedAt(row.createdAt, timeZone),
      ]
        .map(csvCell)
        .join(",")
    );
  }
  return `${lines.join("\n")}\n`;
}