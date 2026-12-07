import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertPasswordMeetsPolicy } from "./password-policy";

describe("assertPasswordMeetsPolicy", () => {
  it("rejects short passwords", () => {
    assert.throws(
      () => assertPasswordMeetsPolicy("short"),
      /at least 8/
    );
  });

  it("accepts passwords at the minimum length", () => {
    assert.doesNotThrow(() => assertPasswordMeetsPolicy("12345678"));
  });
});