import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canonicalFixtureEmail,
  instanceScopedEmail,
  parseInstanceIdFromEmail,
} from "./instance-emails";

describe("instance-scoped emails", () => {
  it("round-trips instance ids", () => {
    const id = "abc12345deadbeef";
    const scoped = instanceScopedEmail("morgan@northline.test", id);
    assert.equal(parseInstanceIdFromEmail(scoped), id);
    assert.equal(canonicalFixtureEmail(scoped), "morgan@northline.test");
  });
});