import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { resolveSeedPassword } from "./seed-password";

describe("resolveSeedPassword", () => {
  const original = process.env.SEED_PASSWORD;

  afterEach(() => {
    if (original === undefined) delete process.env.SEED_PASSWORD;
    else process.env.SEED_PASSWORD = original;
  });

  beforeEach(() => {
    delete process.env.SEED_PASSWORD;
  });

  it("uses SEED_PASSWORD when set", () => {
    process.env.SEED_PASSWORD = "local-test-only";
    const result = resolveSeedPassword();
    assert.equal(result.source, "env");
    assert.equal(result.value, "local-test-only");
  });

  it("generates a password when env is unset", () => {
    const result = resolveSeedPassword();
    assert.equal(result.source, "generated");
    assert.ok(result.value.length >= 16);
  });
});