/** One row on the warehouse pull / pack list (print-only). */
export type PullListLine = {
  id: string;
  itemName: string;
  itemSku: string | null;
  warehouseLocation: string | null;
  /** Reserved for future catalog category; not in schema yet. */
  category: string | null;
  quantityAssigned: number;
};

export type PullListSections = {
  org: PullListLine[];
  client: PullListLine[];
};

export type PullListSourceLine = {
  id: string;
  itemType: string;
  itemName: string;
  itemSku: string | null;
  quantityAssigned: number;
  category?: string | null;
  warehouseLocation?: string | null;
};

function comparePullListLines(a: PullListLine, b: PullListLine): number {
  const locA = a.warehouseLocation?.trim() ?? "";
  const locB = b.warehouseLocation?.trim() ?? "";
  const hasA = locA.length > 0;
  const hasB = locB.length > 0;
  if (hasA !== hasB) return hasA ? -1 : 1;
  if (hasA && hasB) {
    const byLoc = locA.localeCompare(locB, undefined, { sensitivity: "base" });
    if (byLoc !== 0) return byLoc;
  }
  const skuA = (a.itemSku ?? "").toLowerCase();
  const skuB = (b.itemSku ?? "").toLowerCase();
  if (skuA !== skuB) return skuA.localeCompare(skuB);
  return a.itemName.localeCompare(b.itemName, undefined, { sensitivity: "base" });
}

function toRow(line: PullListSourceLine): PullListLine {
  return {
    id: line.id,
    itemName: line.itemName,
    itemSku: line.itemSku,
    warehouseLocation: line.warehouseLocation?.trim()
      ? line.warehouseLocation.trim()
      : null,
    category: line.category ?? null,
    quantityAssigned: line.quantityAssigned,
  };
}

/** Split job inventory into org vs client sections, each sorted for pulling. */
export function buildPullListSections(lines: PullListSourceLine[]): PullListSections {
  const org: PullListLine[] = [];
  const client: PullListLine[] = [];

  for (const line of lines) {
    const row = toRow(line);
    if (line.itemType === "client") {
      client.push(row);
    } else {
      org.push(row);
    }
  }

  org.sort(comparePullListLines);
  client.sort(comparePullListLines);

  return { org, client };
}