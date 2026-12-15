import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { assertNorthlineSandboxServerAction } from "./gate";

describe("sandbox server action gating", () => {
  const before = process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;

  afterEach(() => {
    if (before === undefined) {
      delete process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
    } else {
      process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST = before;
    }
  });

  it("throws when the sandbox host is not configured", () => {
    delete process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
    assert.throws(
      () => assertNorthlineSandboxServerAction(),
      /not configured/
    );
  });

  it("allows when the sandbox host is configured", () => {
    process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST = "sandbox.example.com";
    assert.doesNotThrow(() => assertNorthlineSandboxServerAction());
  });
});