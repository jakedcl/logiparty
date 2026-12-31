import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { displayEmailForUi, FIXTURE_DOMAIN_DISPLAY } from "./display-email";
import {
  listNorthlineFixtureDomains,
  listNorthlineFixtureEmails,
} from "./northline-fixture-mailboxes";
import { instanceScopedEmail } from "@/lib/northline-sandbox/instance-emails";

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

  it("covers every Northline seed domain and strips instance suffixes", () => {
    const domains = listNorthlineFixtureDomains();
    assert.ok(domains.length > 0);
    for (const domain of domains) {
      assert.ok(
        FIXTURE_DOMAIN_DISPLAY[domain],
        `missing display mapping for fixture domain ${domain}`
      );
    }

    const instanceId = "a638677eeda2f167";
    for (const email of listNorthlineFixtureEmails()) {
      const shown = displayEmailForUi(email);
      assert.equal(shown.includes(".test"), false, shown);
      assert.equal(shown.includes(instanceId), false, shown);

      const scoped = instanceScopedEmail(email, instanceId);
      const scopedShown = displayEmailForUi(scoped);
      assert.equal(scopedShown, shown);
      assert.equal(scopedShown.includes(instanceId), false, scopedShown);
    }

    assert.equal(
      displayEmailForUi(`noah.${instanceId}@atlasbrand.test`),
      "noah@atlasbrandworks.com"
    );
  });
});
