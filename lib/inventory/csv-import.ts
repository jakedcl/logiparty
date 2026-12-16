import { normalizeSku } from "@/lib/inventory/sku";
import { WAREHOUSE_LOCATION_MAX_LENGTH } from "@/lib/inventory/warehouse-location";

/** Maximum data rows (excluding header). */
export const INVENTORY_CSV_MAX_ROWS = 500;

/** Reject uploads larger than this to keep server actions predictable. */
export const INVENTORY_CSV_MAX_BYTES = 512 * 1024;

/** DB write chunk size for large imports. */
export const INVENTORY_CSV_IMPORT_BATCH_SIZE = 100;

export const INVENTORY_CSV_SAMPLE_HEADER =
  "sku,name,total_quantity,warehouse_location";

/**
 * Duplicate SKU rules (catalog import):
 * - **Within the CSV file:** only the first row for a normalized SKU is kept; later
 *   rows with the same SKU are rejected with a row-level error (no import for those rows).
 * - **Versus the existing catalog:** controlled by duplicate mode — **skip** (default)
 *   leaves the database row unchanged; **update** overwrites name, total quantity, and
 *   warehouse location for matching SKUs. New SKUs are always inserted.
 */
export const INVENTORY_CSV_DUPLICATE_SKU_RULES =
  "Within the file, only the first row per SKU counts; repeats are errors. " +
  "For SKUs already in the catalog, Skip leaves them unchanged; Update replaces name, quantity, and location.";

export type InventoryCsvDuplicateMode = "skip" | "update";

export type InventoryCsvRowError = {
  line: number;
  reason: string;
};

export type InventoryCsvValidRow = {
  line: number;
  sku: string;
  name: string;
  totalQuantity: number;
  warehouseLocation: string | null;
};

export type ParseInventoryCsvResult = {
  validRows: InventoryCsvValidRow[];
  errors: InventoryCsvRowError[];
};

const REQUIRED_HEADERS = ["sku", "name"] as const;
const QUANTITY_HEADERS = ["total_quantity", "quantity", "qty"] as const;

function normalizeHeader(cell: string): string {
  return cell
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
}

/** Minimal RFC 4180-style CSV row parser (one record per call). */
export function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function splitCsvLines(text: string): string[] {
  const lines: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          current += '""';
          i++;
        } else {
          inQuotes = false;
          current += ch;
        }
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      current += ch;
    } else if (ch === "\n") {
      lines.push(current.replace(/\r$/, ""));
      current = "";
    } else if (ch === "\r") {
      // wait for \n or treat as newline
      const next = text[i + 1];
      if (next !== "\n") {
        lines.push(current);
        current = "";
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0 || text.endsWith("\n") || text.endsWith("\r")) {
    lines.push(current.replace(/\r$/, ""));
  }
  return lines;
}

function parseQuantityCell(
  raw: string | undefined,
  line: number,
  errors: InventoryCsvRowError[]
): number | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    errors.push({ line, reason: "Quantity is required" });
    return null;
  }
  if (!/^\d+$/.test(trimmed)) {
    errors.push({
      line,
      reason: "Quantity must be a non-negative whole number",
    });
    return null;
  }
  return Number.parseInt(trimmed, 10);
}

function parseWarehouseLocationCell(
  raw: string | undefined,
  line: number,
  errors: InventoryCsvRowError[]
): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  if (trimmed.length > WAREHOUSE_LOCATION_MAX_LENGTH) {
    errors.push({
      line,
      reason: `Warehouse location must be at most ${WAREHOUSE_LOCATION_MAX_LENGTH} characters`,
    });
    return null;
  }
  return trimmed;
}

export function parseAndValidateInventoryCsv(
  csvText: string
): ParseInventoryCsvResult {
  const errors: InventoryCsvRowError[] = [];
  const trimmed = csvText.trim();
  if (!trimmed) {
    return {
      validRows: [],
      errors: [{ line: 1, reason: "File is empty" }],
    };
  }

  const lines = splitCsvLines(trimmed).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return {
      validRows: [],
      errors: [{ line: 1, reason: "File is empty" }],
    };
  }

  const headerCells = parseCsvRow(lines[0]).map(normalizeHeader);
  const headerIndex = new Map<string, number>();
  for (let i = 0; i < headerCells.length; i++) {
    const h = headerCells[i];
    if (h && !headerIndex.has(h)) headerIndex.set(h, i);
  }

  for (const required of REQUIRED_HEADERS) {
    if (!headerIndex.has(required)) {
      errors.push({
        line: 1,
        reason: `Missing required column "${required}"`,
      });
    }
  }
  const quantityHeader = QUANTITY_HEADERS.find((h) => headerIndex.has(h));
  if (!quantityHeader) {
    errors.push({
      line: 1,
      reason: 'Missing quantity column (use "total_quantity" or "quantity")',
    });
  }
  if (errors.length > 0) {
    return { validRows: [], errors };
  }

  const dataLines = lines.slice(1);
  if (dataLines.length > INVENTORY_CSV_MAX_ROWS) {
    return {
      validRows: [],
      errors: [
        {
          line: 1,
          reason: `Too many rows (${dataLines.length}); maximum is ${INVENTORY_CSV_MAX_ROWS}`,
        },
      ],
    };
  }

  const skuCol = headerIndex.get("sku")!;
  const nameCol = headerIndex.get("name")!;
  const qtyCol = headerIndex.get(quantityHeader!)!;
  const locationCol = headerIndex.get("warehouse_location");

  const validRows: InventoryCsvValidRow[] = [];
  const firstLineBySku = new Map<string, number>();

  for (let i = 0; i < dataLines.length; i++) {
    const lineNumber = i + 2;
    const cells = parseCsvRow(dataLines[i]);
    const get = (col: number) => (col < cells.length ? cells[col] : "");

    const sku = normalizeSku(get(skuCol));
    if (!sku) {
      errors.push({ line: lineNumber, reason: "SKU is required" });
      continue;
    }

    const priorLine = firstLineBySku.get(sku);
    if (priorLine != null) {
      errors.push({
        line: lineNumber,
        reason: `Duplicate SKU in this file (same as line ${priorLine})`,
      });
      continue;
    }

    const name = get(nameCol).trim();
    if (!name) {
      errors.push({ line: lineNumber, reason: "Name is required" });
      continue;
    }

    const rowErrorsBefore = errors.length;
    const totalQuantity = parseQuantityCell(get(qtyCol), lineNumber, errors);
    const warehouseLocation = locationCol != null
      ? parseWarehouseLocationCell(get(locationCol), lineNumber, errors)
      : null;

    if (errors.length > rowErrorsBefore) continue;

    firstLineBySku.set(sku, lineNumber);
    validRows.push({
      line: lineNumber,
      sku,
      name,
      totalQuantity: totalQuantity!,
      warehouseLocation,
    });
  }

  return { validRows, errors };
}

export function assertInventoryCsvByteSize(byteLength: number): void {
  if (byteLength > INVENTORY_CSV_MAX_BYTES) {
    throw new Error(
      `CSV file is too large (max ${Math.round(INVENTORY_CSV_MAX_BYTES / 1024)} KB)`
    );
  }
}

export type ExistingCatalogSku = {
  id: string;
  sku: string;
};

export type PlannedCsvImportOp =
  | { kind: "insert"; row: InventoryCsvValidRow }
  | { kind: "update"; row: InventoryCsvValidRow; existingId: string }
  | { kind: "skip"; row: InventoryCsvValidRow; existingId: string };

export function planInventoryCsvImport(
  validRows: InventoryCsvValidRow[],
  existingBySku: Map<string, ExistingCatalogSku>,
  duplicateMode: InventoryCsvDuplicateMode
): PlannedCsvImportOp[] {
  const ops: PlannedCsvImportOp[] = [];
  for (const row of validRows) {
    const existing = existingBySku.get(row.sku);
    if (!existing) {
      ops.push({ kind: "insert", row });
      continue;
    }
    if (duplicateMode === "skip") {
      ops.push({ kind: "skip", row, existingId: existing.id });
    } else {
      ops.push({ kind: "update", row, existingId: existing.id });
    }
  }
  return ops;
}

export function chunkArray<T>(items: T[], size: number): T[][] {
  if (size <= 0) return [items];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}