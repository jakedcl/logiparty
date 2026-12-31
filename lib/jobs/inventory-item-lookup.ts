import { and, eq, inArray } from "drizzle-orm";
import { withOrgQuery, type OrgActor } from "@/lib/db";
import {
  clientInventoryItems,
  inventoryItems,
  type ClientInventoryItem,
  type InventoryItem,
  type JobInventoryLine,
} from "@/lib/db/schema";
import { resolveObjectDownloadUrl } from "@/lib/storage/resolve-object-url";

export type InventoryItemMaps = {
  clientById: Map<string, ClientInventoryItem>;
  orgById: Map<string, InventoryItem>;
};

function uniqueIds(lines: JobInventoryLine[], kind: "client" | "org"): string[] {
  const ids = new Set<string>();
  for (const line of lines) {
    if (kind === "client" && line.itemType === "client" && line.clientItemId) {
      ids.add(line.clientItemId);
    }
    if (kind === "org" && line.orgItemId) {
      ids.add(line.orgItemId);
    }
  }
  return [...ids];
}

/**
 * Load only catalog rows referenced by job inventory lines (not the full org catalogs).
 */
export async function inventoryItemMapsForLines(
  orgId: string,
  lines: JobInventoryLine[],
  actor?: OrgActor
): Promise<InventoryItemMaps> {
  const clientIds = uniqueIds(lines, "client");
  const orgIds = uniqueIds(lines, "org");

  const [clientItems, orgItems] = await Promise.all([
    clientIds.length === 0
      ? Promise.resolve([] as ClientInventoryItem[])
      : withOrgQuery<ClientInventoryItem[]>(
          orgId,
          (database) =>
            database
              .select()
              .from(clientInventoryItems)
              .where(
                and(
                  eq(clientInventoryItems.orgId, orgId),
                  inArray(clientInventoryItems.id, clientIds)
                )
              ),
          actor
        ),
    orgIds.length === 0
      ? Promise.resolve([] as InventoryItem[])
      : withOrgQuery<InventoryItem[]>(
          orgId,
          (database) =>
            database
              .select()
              .from(inventoryItems)
              .where(
                and(
                  eq(inventoryItems.orgId, orgId),
                  inArray(inventoryItems.id, orgIds)
                )
              ),
          actor
        ),
  ]);

  return {
    clientById: new Map(clientItems.map((i) => [i.id, i])),
    orgById: new Map(orgItems.map((i) => [i.id, i])),
  };
}

export function enrichJobInventoryLine(
  line: JobInventoryLine,
  maps: InventoryItemMaps
): {
  itemName: string;
  itemSku: string | null;
} {
  if (line.itemType === "client" && line.clientItemId) {
    const item = maps.clientById.get(line.clientItemId);
    return {
      itemName: item?.name ?? "Unknown client item",
      itemSku: item?.sku ?? null,
    };
  }
  const item = line.orgItemId ? maps.orgById.get(line.orgItemId) : undefined;
  return {
    itemName: item?.name ?? "Unknown our inventory item",
    itemSku: item?.sku ?? null,
  };
}

/** `photoUrl` is the client catalog photo; org equipment has none. */
export type JobDetailLine = JobInventoryLine & {
  itemName: string;
  itemSku: string | null;
  photoUrl: string | null;
};

/** By name. Saving a count reorders the table, and rows must not jump under a thumb. */
export function byItemName(
  a: { id: string; itemName: string },
  b: { id: string; itemName: string }
): number {
  return a.itemName.localeCompare(b.itemName) || a.id.localeCompare(b.id);
}

/** Job lines with the item name, SKU and photo a list row shows, in name order. */
export async function withItemDetails(
  orgId: string,
  lines: JobInventoryLine[]
): Promise<JobDetailLine[]> {
  const maps = await inventoryItemMapsForLines(orgId, lines);
  const detailed = await Promise.all(
    lines.map(async (line) => {
      const photoKey = line.clientItemId
        ? maps.clientById.get(line.clientItemId)?.photoStorageKey
        : null;
      return {
        ...line,
        ...enrichJobInventoryLine(line, maps),
        photoUrl: photoKey ? await resolveObjectDownloadUrl(photoKey) : null,
      };
    })
  );
  return detailed.sort(byItemName);
}
