import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  demoSeedPublicUrl,
  isDemoSeedStorageKey,
  resolveObjectDownloadUrl,
} from "./resolve-object-url";

describe("demo seed storage keys", () => {
  it("detects seed paths", () => {
    assert.equal(isDemoSeedStorageKey("seed/items/rolling-cooler.webp"), true);
    assert.equal(isDemoSeedStorageKey("/seed/items/rolling-cooler.webp"), true);
    assert.equal(isDemoSeedStorageKey("org/real-key"), false);
  });

  it("resolves public URLs without R2", async () => {
    assert.equal(
      demoSeedPublicUrl("seed/items/rolling-cooler.webp"),
      "/seed/items/rolling-cooler.webp"
    );
    const url = await resolveObjectDownloadUrl("seed/items/rolling-cooler.webp");
    assert.equal(url, "/seed/items/rolling-cooler.webp");
  });

  it("resolves Northline walkthrough job document PDFs", async () => {
    const url = await resolveObjectDownloadUrl(
      "seed/documents/waterfront-coi.pdf"
    );
    assert.equal(url, "/seed/documents/waterfront-coi.pdf");
  });
});