import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { isNorthlineSandboxDeployed } from "./enabled";

describe("isNorthlineSandboxDeployed", () => {
  const before = process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;

  afterEach(() => {
    if (before === undefined) {
      delete process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
    } else {
      process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST = before;
    }
  });

  it("is false when the host env is absent", () => {
    delete process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
    assert.equal(isNorthlineSandboxDeployed(), false);
  });

  it("is true when the host env is set", () => {
    process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST = "northline-sandbox.example.com";
    assert.equal(isNorthlineSandboxDeployed(), true);
  });
});