import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SessionMembership } from "@/lib/auth/permissions";
import {
  canDeleteJobDocument,
  canUploadJobDocuments,
  staffJobDocumentUploaderRole,
} from "@/lib/auth/document-permissions";

const manager: SessionMembership = {
  isOrgAdmin: false,
  isManager: true,
  isStaff: false,
  isClient: false,
};
const staff: SessionMembership = {
  isOrgAdmin: false,
  isManager: false,
  isStaff: true,
  isClient: false,
};
const client: SessionMembership = {
  isOrgAdmin: false,
  isManager: false,
  isStaff: false,
  isClient: true,
};
const staffUserId = "staff-user";
const managerUserId = "manager-user";
const clientUserId = "client-user";

describe("canUploadJobDocuments", () => {
  it("allows managers and clients without assignment", () => {
    assert.equal(canUploadJobDocuments(manager, false), true);
    assert.equal(canUploadJobDocuments(client, false), true);
  });

  it("allows assigned staff only", () => {
    assert.equal(canUploadJobDocuments(staff, true), true);
    assert.equal(canUploadJobDocuments(staff, false), false);
  });
});

describe("canDeleteJobDocument", () => {
  it("lets managers delete any document", () => {
    assert.equal(
      canDeleteJobDocument(manager, {
        uploadedBy: clientUserId,
        uploaderRole: "client",
      }, managerUserId),
      true
    );
  });

  it("lets clients delete only their uploads", () => {
    assert.equal(
      canDeleteJobDocument(client, {
        uploadedBy: clientUserId,
        uploaderRole: "client",
      }, clientUserId),
      true
    );
    assert.equal(
      canDeleteJobDocument(client, {
        uploadedBy: managerUserId,
        uploaderRole: "manager",
      }, clientUserId),
      false
    );
  });

  it("lets staff delete only their own uploads, never client or manager files", () => {
    assert.equal(
      canDeleteJobDocument(staff, {
        uploadedBy: staffUserId,
        uploaderRole: "manager",
      }, staffUserId),
      true
    );
    assert.equal(
      canDeleteJobDocument(staff, {
        uploadedBy: managerUserId,
        uploaderRole: "manager",
      }, staffUserId),
      false
    );
    assert.equal(
      canDeleteJobDocument(staff, {
        uploadedBy: clientUserId,
        uploaderRole: "client",
      }, staffUserId),
      false
    );
    assert.equal(
      canDeleteJobDocument(staff, {
        uploadedBy: "other-staff",
        uploaderRole: "manager",
      }, staffUserId),
      false
    );
  });
});

describe("staffJobDocumentUploaderRole", () => {
  it("uses manager enum value because uploader_role has no staff value", () => {
    assert.equal(staffJobDocumentUploaderRole(), "manager");
  });
});