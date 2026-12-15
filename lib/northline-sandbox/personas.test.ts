import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isAllowlistedSandboxPersonaEmail,
  NORTHLINE_SANDBOX_PERSONAS,
} from "./personas";

describe("sandbox persona allowlist", () => {
  it("includes the six fixture personas only", () => {
    assert.equal(NORTHLINE_SANDBOX_PERSONAS.length, 6);
    const emails = NORTHLINE_SANDBOX_PERSONAS.map((p) => p.email).sort();
    assert.deepEqual(emails, [
      "alex@summit.test",
      "jamie@northline.test",
      "morgan@northline.test",
      "pat@northline.test",
      "riley@northline.test",
      "sam@harbor.test",
    ]);
  });

  it("rejects dev-only and extra seed emails", () => {
    assert.equal(isAllowlistedSandboxPersonaEmail("dana@northline.test"), false);
    assert.equal(isAllowlistedSandboxPersonaEmail("chris@northline.test"), false);
    assert.equal(isAllowlistedSandboxPersonaEmail("morgan@northline.test"), true);
  });
});