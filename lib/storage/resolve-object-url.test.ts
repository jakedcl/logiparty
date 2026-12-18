import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  demoSeedPublicUrl,
  isDemoSeedStorageKey,
  resolveObjectDownloadUrl,
} from "./resolve-object-url";

describe("demo seed storage keys", () => {
  it("detects seed paths", () => {
    assert.equal(isDemoSeedStorageKey("seed/items/bar.svg"), true);
    assert.equal(isDemoSeedStorageKey("/seed/items/bar.svg"), true);
    assert.equal(isDemoSeedStorageKey("org/real-key"), false);
  });

  it("resolves public URLs without R2", async () => {
    assert.equal(demoSeedPublicUrl("seed/items/bar.svg"), "/seed/items/bar.svg");
    const url = await resolveObjectDownloadUrl("seed/items/bar.svg");
    assert.equal(url, "/seed/items/bar.svg");
  });

  it("resolves Northline walkthrough job document PDFs", async () => {
    const url = await resolveObjectDownloadUrl(
      "seed/documents/waterfront-coi.pdf"
    );
    assert.equal(url, "/seed/documents/waterfront-coi.pdf");
  });
});