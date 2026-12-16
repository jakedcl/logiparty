import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapDuplicatedCrewAssignments } from "./crew-actual-hours";
import {
  buildDuplicatedJobInsert,
  duplicatedJobName,
  mapDuplicatedFleetAssignments,
  mapDuplicatedInventoryLines,
  mapDuplicatedLocations,
  pickJobDuplicateCoreFields,
} from "./duplicate";
import type {
  Job,
  JobFleetAssignment,
  JobInventoryLine,
  JobLocation,
} from "@/lib/db/schema";

function sampleJob(overrides: Partial<Job> = {}): Job {
  return {
    id: "job-source",
    orgId: "org-1",
    clientCompanyId: "client-co",
    name: "Trade Show Load",
    status: "completed",
    jobStart: new Date("2026-01-10T15:00:00.000Z"),
    jobEnd: new Date("2026-01-11T23:00:00.000Z"),
    loadInStart: new Date("2026-01-09T14:00:00.000Z"),
    loadInEnd: new Date("2026-01-09T18:00:00.000Z"),
    loadOutStart: new Date("2026-01-12T10:00:00.000Z"),
    loadOutEnd: new Date("2026-01-12T14:00:00.000Z"),
    clientPocName: "Alex",
    clientPocPhone: "555-0100",
    jobLeadUserId: "lead-user",
    notes: "Dock B",
    createdBy: "creator-old",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    quoteId: "quote-1",
    quoteVersion: 2,
    coiRequired: true,
    coiReceived: true,
    deliveryType: "venue",
    boothOrRoom: "Booth 10",
    venueLogisticsNotes: "Use loading dock C",
    updatedAt: new Date("2026-01-13T00:00:00.000Z"),
    ...overrides,
  };
}

describe("duplicatedJobName", () => {
  it("appends (copy) to the source name", () => {
    assert.equal(duplicatedJobName("Gala"), "Gala (copy)");
  });
});

describe("pickJobDuplicateCoreFields", () => {
  it("copies client and planning fields only", () => {
    const source = sampleJob();
    assert.deepEqual(pickJobDuplicateCoreFields(source), {
      clientCompanyId: "client-co",
      clientPocName: "Alex",
      clientPocPhone: "555-0100",
      notes: "Dock B",
      jobLeadUserId: "lead-user",
    });
  });
});

describe("buildDuplicatedJobInsert", () => {
  it("creates draft job without quote link or event dates", () => {
    const source = sampleJob();
    const windows = {
      loadInStart: new Date("2026-02-01T14:00:00.000Z"),
      loadInEnd: new Date("2026-02-01T18:00:00.000Z"),
      loadOutStart: new Date("2026-02-05T10:00:00.000Z"),
      loadOutEnd: new Date("2026-02-05T14:00:00.000Z"),
    };
    const row = buildDuplicatedJobInsert({
      source,
      newJobId: "job-new",
      orgId: "org-1",
      createdBy: "manager-1",
      windows,
    });
    assert.equal(row.id, "job-new");
    assert.equal(row.status, "draft");
    assert.equal(row.name, "Trade Show Load (copy)");
    assert.equal(row.quoteId, null);
    assert.equal(row.quoteVersion, null);
    assert.equal(row.jobStart, null);
    assert.equal(row.jobEnd, null);
    assert.equal(row.loadInStart, windows.loadInStart);
    assert.equal(row.createdBy, "manager-1");
    assert.equal(row.clientCompanyId, source.clientCompanyId);
    assert.equal(row.coiRequired, true);
    assert.equal(row.coiReceived, false);
    assert.equal(row.deliveryType, "venue");
    assert.equal(row.boothOrRoom, "Booth 10");
    assert.equal(row.venueLogisticsNotes, "Use loading dock C");
  });
});

describe("mapDuplicatedInventoryLines", () => {
  it("keeps assigned qty and zeros loaded", () => {
    const lines: JobInventoryLine[] = [
      {
        id: "line-1",
        jobId: "job-source",
        orgId: "org-1",
        itemType: "client",
        clientItemId: "item-a",
        orgItemId: null,
        quantityAssigned: 12,
        quantityLoaded: 12,
        quantityReturned: 10,
        quantityMissing: 1,
        quantityDamaged: 1,
        returnNotes: "Scratch on case",
        damagePhotoStorageKey: "org/jobs/x/damage.jpg",
        returnCheckedInAt: new Date("2026-01-12T18:00:00.000Z"),
      },
    ];
    const mapped = mapDuplicatedInventoryLines(
      lines,
      "job-new",
      "org-1",
      () => "line-new"
    );
    assert.equal(mapped.length, 1);
    assert.equal(mapped[0].quantityAssigned, 12);
    assert.equal(mapped[0].quantityLoaded, 0);
    assert.equal(mapped[0].quantityReturned, 0);
    assert.equal(mapped[0].quantityMissing, 0);
    assert.equal(mapped[0].quantityDamaged, 0);
    assert.equal(mapped[0].returnNotes, null);
    assert.equal(mapped[0].damagePhotoStorageKey, null);
    assert.equal(mapped[0].returnCheckedInAt, null);
    assert.equal(mapped[0].jobId, "job-new");
  });
});

describe("mapDuplicatedLocations", () => {
  it("copies venue rows with new ids", () => {
    const locations: JobLocation[] = [
      {
        id: "loc-1",
        jobId: "job-source",
        orgId: "org-1",
        label: "Venue",
        address: "100 Main St",
        sortOrder: 0,
      },
    ];
    const mapped = mapDuplicatedLocations(
      locations,
      "job-new",
      "org-1",
      () => "loc-new"
    );
    assert.deepEqual(mapped[0], {
      id: "loc-new",
      jobId: "job-new",
      orgId: "org-1",
      label: "Venue",
      address: "100 Main St",
      sortOrder: 0,
    });
  });
});

describe("mapDuplicatedCrewAssignments", () => {
  it("never copies actual_hours onto a duplicated job", () => {
    const mapped = mapDuplicatedCrewAssignments(
      [
        {
          id: "crew-1",
          jobId: "job-source",
          orgId: "org-1",
          userId: "user-1",
          phase: "LoadIn",
          assignedRole: "Laborer",
          actualHours: "12.5",
        },
      ],
      "job-new",
      "org-1",
      () => "crew-new"
    );
    assert.equal(mapped[0]!.actualHours, null);
  });
});

describe("mapDuplicatedFleetAssignments", () => {
  it("copies fleet vehicle ids onto the new job", () => {
    const rows: JobFleetAssignment[] = [
      {
        jobId: "job-source",
        orgId: "org-1",
        fleetVehicleId: "truck-1",
      },
    ];
    const mapped = mapDuplicatedFleetAssignments(rows, "job-new", "org-1");
    assert.deepEqual(mapped, [
      { jobId: "job-new", orgId: "org-1", fleetVehicleId: "truck-1" },
    ]);
  });
});