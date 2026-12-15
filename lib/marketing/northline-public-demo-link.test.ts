import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
import {
  marketingDemoHref,
  marketingDemoIsExternal,
  northlinePublicDemoLaunchHref,
} from "./northline-public-demo-link";

describe("northline public demo marketing links", () => {
  const envKey = "NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_ORIGIN";

  afterEach(() => {
    delete process.env[envKey];
  });

  it("falls back to scripted tour when origin unset", () => {
    delete process.env[envKey];
    assert.equal(northlinePublicDemoLaunchHref(), null);
    assert.equal(marketingDemoHref(), "/demo");
    assert.equal(marketingDemoIsExternal(), false);
  });

  it("builds launch URL without trailing slash on origin", () => {
    process.env[envKey] = "https://demo.example.com/";
    assert.equal(
      northlinePublicDemoLaunchHref(),
      "https://demo.example.com/demo/launch",
    );
    assert.equal(marketingDemoIsExternal(), true);
  });
});