import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assignableVehicles } from "./vehicle-options";

const vehicle = (id: string) => ({ id, name: `Truck ${id}`, plate: null });

describe("assignableVehicles", () => {
  it("lists free vehicles first and names the job that has a busy one", () => {
    const options = assignableVehicles(
      [vehicle("a"), vehicle("b"), vehicle("c")],
      [
        { fleetVehicleId: "a", jobName: "Pier Gala" },
        { fleetVehicleId: "a", jobName: "Later Job" },
      ]
    );
    assert.deepEqual(
      options.map((v) => [v.id, v.busyOn]),
      [
        ["b", null],
        ["c", null],
        ["a", "Pier Gala"],
      ]
    );
  });

  it("ignores holds on vehicles that are not listed", () => {
    const options = assignableVehicles(
      [vehicle("a")],
      [{ fleetVehicleId: "retired", jobName: "Pier Gala" }]
    );
    assert.equal(options.length, 1);
    assert.equal(options[0].busyOn, null);
  });
});
