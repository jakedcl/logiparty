import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isJobDeliveryType,
  jobDeliveryTypeLabel,
  jobRequirementsFromForm,
  parseCheckbox,
  parseOptionalJobDeliveryType,
  pickJobDuplicateRequirementFields,
} from "./requirements";
import type { Job } from "@/lib/db/schema";

function requirementsJob(overrides: Partial<Job> = {}): Job {
  return {
    id: "job-1",
    orgId: "org-1",
    clientCompanyId: "co-1",
    name: "Show",
    status: "upcoming",
    jobStart: null,
    jobEnd: null,
    loadInStart: null,
    loadInEnd: null,
    loadOutStart: null,
    loadOutEnd: null,
    clientPocName: null,
    clientPocPhone: null,
    jobLeadUserId: null,
    notes: null,
    createdBy: null,
    createdAt: new Date(),
    quoteId: null,
    quoteVersion: null,
    coiRequired: true,
    coiReceived: true,
    deliveryType: "venue",
    boothOrRoom: "Hall A · 12",
    venueLogisticsNotes: "Freight elevator only before 8am",
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("job delivery type", () => {
  it("accepts known values only", () => {
    assert.equal(isJobDeliveryType("venue"), true);
    assert.equal(isJobDeliveryType("advance_warehouse"), true);
    assert.equal(isJobDeliveryType("dock"), false);
  });

  it("maps labels for display", () => {
    assert.equal(jobDeliveryTypeLabel("marshaling_yard"), "Marshaling yard");
    assert.equal(jobDeliveryTypeLabel(null), null);
  });
});

describe("jobRequirementsFromForm", () => {
  it("parses checkboxes and optional fields", () => {
    const fd = new FormData();
    fd.set("coiRequired", "on");
    fd.set("coiReceived", "on");
    fd.set("deliveryType", "advance_warehouse");
    fd.set("boothOrRoom", "  Booth 9 ");
    fd.set("venueLogisticsNotes", "Dock 3");

    assert.deepEqual(jobRequirementsFromForm(fd), {
      coiRequired: true,
      coiReceived: true,
      deliveryType: "advance_warehouse",
      boothOrRoom: "Booth 9",
      venueLogisticsNotes: "Dock 3",
    });
  });

  it("treats absent checkboxes as false", () => {
    const fd = new FormData();
    const parsed = jobRequirementsFromForm(fd);
    assert.equal(parsed.coiRequired, false);
    assert.equal(parsed.coiReceived, false);
    assert.equal(parsed.deliveryType, null);
  });
});

describe("parseCheckbox", () => {
  it("handles common truthy values", () => {
    assert.equal(parseCheckbox("on"), true);
    assert.equal(parseCheckbox("true"), true);
    assert.equal(parseCheckbox(null), false);
  });
});

describe("parseOptionalJobDeliveryType", () => {
  it("rejects invalid delivery type", () => {
    assert.throws(() => parseOptionalJobDeliveryType("truck"), /Invalid delivery type/);
  });
});

describe("pickJobDuplicateRequirementFields", () => {
  it("copies requirement fields except COI received", () => {
    const source = requirementsJob();
    assert.deepEqual(pickJobDuplicateRequirementFields(source), {
      coiRequired: true,
      deliveryType: "venue",
      boothOrRoom: "Hall A · 12",
      venueLogisticsNotes: "Freight elevator only before 8am",
    });
  });
});