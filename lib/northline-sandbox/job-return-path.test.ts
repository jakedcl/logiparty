import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveSandboxReturnPath } from "./job-return-path";

describe("resolveSandboxReturnPath", () => {
  it("keeps a manager on a dashboard job detail URL", () => {
    const path = resolveSandboxReturnPath({
      returnTo: "/dashboard/jobs/abc-123",
      isOrgAdmin: false,
      isManager: true,
      isStaff: true,
      isClient: false,
      defaultPath: "/dashboard",
    });
    assert.equal(path, "/dashboard/jobs/abc-123");
  });

  it("falls back when a client cannot open staff job URLs", () => {
    const path = resolveSandboxReturnPath({
      returnTo: "/dashboard/jobs/abc-123",
      isOrgAdmin: false,
      isManager: false,
      isStaff: false,
      isClient: true,
      defaultPath: "/portal",
    });
    assert.equal(path, "/portal");
  });
});