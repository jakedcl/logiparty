import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { instanceScopedEmail } from "./instance-emails";
import {
  publicDemoInstanceUserEmails,
  shouldDeleteUserOnPublicDemoCleanup,
} from "./instance-user-cleanup";

describe("public demo instance user cleanup", () => {
  const instanceA = "aaaaaaaaaaaaaaaa";
  const instanceB = "bbbbbbbbbbbbbbbb";

  it("targets only that copy's fixture mailboxes", () => {
    const emails = publicDemoInstanceUserEmails(instanceA);
    assert.ok(emails.length >= 9);
    assert.ok(emails.every((e) => e.includes(`.${instanceA}@`)));
    assert.equal(
      emails.includes(instanceScopedEmail("morgan@northline.test", instanceA)),
      true
    );
    assert.equal(
      emails.includes(instanceScopedEmail("morgan@northline.test", instanceB)),
      false
    );
  });

  it("never deletes private sandbox or cross-org users", () => {
    const scoped = instanceScopedEmail("morgan@northline.test", instanceA);
    assert.equal(
      shouldDeleteUserOnPublicDemoCleanup("morgan@northline.test", instanceA, false),
      false
    );
    assert.equal(
      shouldDeleteUserOnPublicDemoCleanup(scoped, instanceA, true),
      false
    );
    assert.equal(
      shouldDeleteUserOnPublicDemoCleanup(scoped, instanceB, false),
      false
    );
    assert.equal(
      shouldDeleteUserOnPublicDemoCleanup(scoped, instanceA, false),
      true
    );
    assert.equal(
      shouldDeleteUserOnPublicDemoCleanup("admin@nydac.test", instanceA, false),
      false
    );
  });
});