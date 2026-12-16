import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isStaticMetadataPath } from "@/lib/proxy/metadata-paths";

describe("isStaticMetadataPath", () => {
  it("allows PWA and SEO metadata", () => {
    assert.equal(isStaticMetadataPath("/manifest.webmanifest"), true);
    assert.equal(isStaticMetadataPath("/robots.txt"), true);
    assert.equal(isStaticMetadataPath("/sitemap.xml"), true);
  });

  it("allows favicons and brand icons", () => {
    assert.equal(isStaticMetadataPath("/favicon.ico"), true);
    assert.equal(isStaticMetadataPath("/favicon.svg"), true);
    assert.equal(isStaticMetadataPath("/brand/icon-192.png"), true);
  });

  it("does not treat app routes as metadata", () => {
    assert.equal(isStaticMetadataPath("/dashboard"), false);
    assert.equal(isStaticMetadataPath("/demo/launch"), false);
  });
});