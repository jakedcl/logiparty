import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { displayEmailForUi } from "./display-email";

describe("displayEmailForUi", () => {
  it("maps northline fixture domains for staff", () => {
    assert.equal(
      displayEmailForUi("morgan@northline.test"),
      "morgan@northlinelogistics.com"
    );
    assert.equal(
      displayEmailForUi("morgan.a1b2c3d4@northline.test"),
      "morgan@northlinelogistics.com"
    );
  });

  it("maps client fixture domains", () => {
    assert.equal(
      displayEmailForUi("alex@summit.test"),
      "alex@summitbrands.com"
    );
    assert.equal(
      displayEmailForUi("sam@harbor.test"),
      "sam@harborco.nyc"
    );
  });
});