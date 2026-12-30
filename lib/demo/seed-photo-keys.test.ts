import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  NORTHLINE_CLIENT_ITEM_PHOTOS,
  NORTHLINE_DAMAGE_PHOTO,
  NORTHLINE_RECEIPT_PHOTOS,
} from "./seed-photo-keys";

function publicPath(storageKey: string): string {
  return join(process.cwd(), "public", storageKey);
}

describe("Northline demo seed photos", () => {
  it("ships a static file for every catalog, receiving, and damage key", () => {
    const keys = new Set([
      ...Object.values(NORTHLINE_CLIENT_ITEM_PHOTOS),
      ...Object.values(NORTHLINE_RECEIPT_PHOTOS),
      NORTHLINE_DAMAGE_PHOTO,
    ]);
    for (const key of keys) {
      assert.equal(existsSync(publicPath(key)), true, key);
      assert.match(key, /\.webp$/);
    }
  });
});
