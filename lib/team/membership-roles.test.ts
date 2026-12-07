import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  orgAdminFlagChangeForbidden,
  wouldRemoveLastOrgAdmin,
} from "./membership-roles";

describe("orgAdminFlagChangeForbidden", () => {
  it("blocks non-admins from granting org admin", () => {
    assert.equal(
      orgAdminFlagChangeForbidden({
        actorIsOrgAdmin: false,
        currentIsOrgAdmin: false,
        nextIsOrgAdmin: true,
      }),
      true
    );
  });

  it("allows org admin to grant org admin", () => {
    assert.equal(
      orgAdminFlagChangeForbidden({
        actorIsOrgAdmin: true,
        currentIsOrgAdmin: false,
        nextIsOrgAdmin: true,
      }),
      false
    );
  });

  it("allows unchanged org-admin flag for managers", () => {
    assert.equal(
      orgAdminFlagChangeForbidden({
        actorIsOrgAdmin: false,
        currentIsOrgAdmin: false,
        nextIsOrgAdmin: false,
      }),
      false
    );
  });
});

describe("wouldRemoveLastOrgAdmin", () => {
  it("detects demoting the sole admin", () => {
    assert.equal(
      wouldRemoveLastOrgAdmin({
        targetWasOrgAdmin: true,
        nextIsOrgAdmin: false,
        orgAdminCount: 1,
      }),
      true
    );
  });

  it("allows demoting one of several admins", () => {
    assert.equal(
      wouldRemoveLastOrgAdmin({
        targetWasOrgAdmin: true,
        nextIsOrgAdmin: false,
        orgAdminCount: 2,
      }),
      false
    );
  });
});