import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  publicDemoTourRole,
  publicDemoTourSteps,
  tourHrefMatches,
} from "./public-tour";

describe("public demo tour", () => {
  it("uses the three manager stops from the demo bar", () => {
    const steps = publicDemoTourSteps("manager");
    assert.equal(steps.length, 3);
    assert.equal(steps[0]?.href, "/dashboard/dispatch");
    assert.equal(steps[1]?.href, "/dashboard/inventory?tab=client");
    assert.equal(steps[2]?.href, "/dashboard/invoices/storage");
  });

  it("picks a role from the session flags", () => {
    assert.equal(publicDemoTourRole({ isClient: true }), "client");
    assert.equal(
      publicDemoTourRole({ isStaff: true, isManager: false }),
      "staff"
    );
    assert.equal(publicDemoTourRole({ isManager: true }), "manager");
  });

  it("matches inventory tab query strings", () => {
    assert.equal(
      tourHrefMatches(
        "/dashboard/inventory?tab=client",
        "/dashboard/inventory",
        "?tab=client&companyId=abc"
      ),
      true
    );
    assert.equal(
      tourHrefMatches(
        "/dashboard/inventory?tab=client",
        "/dashboard/inventory",
        "?tab=fleet"
      ),
      false
    );
  });
});
