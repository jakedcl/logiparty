import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
import {
  marketingDemoHref,
  marketingDemoIsExternal,
  marketingPublicDemoOrigin,
  northlinePublicDemoLaunchHref,
} from "./northline-public-demo-link";

describe("northline public demo marketing links", () => {
  const envKey = "NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_ORIGIN";

  afterEach(() => {
    delete process.env[envKey];
  });

  it("uses default try origin when env unset", () => {
    delete process.env[envKey];
    assert.equal(northlinePublicDemoLaunchHref(), null);
    assert.equal(marketingPublicDemoOrigin(), "https://try.logiparty.com");
    assert.equal(
      marketingDemoHref(),
      "https://try.logiparty.com/demo/launch",
    );
    assert.equal(marketingDemoIsExternal(), true);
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