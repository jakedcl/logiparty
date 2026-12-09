import assert from "node:assert/strict";
import { it } from "node:test";
import {
  buildApexOrigin,
  buildTenantOrigin,
  getOrgSlugFromHost,
} from "./subdomain";

it("maps only the dedicated sandbox host to Northline when enabled", (context) => {
  const before = process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
  context.after(() => {
    if (before === undefined) delete process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
    else process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST = before;
  });

  const host = "qa-example.vercel.app";
  process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST = host;
  assert.equal(getOrgSlugFromHost(host), "northline");
  assert.equal(getOrgSlugFromHost("unrelated.vercel.app"), null);
  assert.equal(getOrgSlugFromHost("northline.logiparty.com"), null);
  assert.equal(buildTenantOrigin("northline"), `https://${host}`);
  assert.equal(buildApexOrigin(), `https://${host}`);

  delete process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
  assert.equal(getOrgSlugFromHost(host), null);
  assert.equal(getOrgSlugFromHost(`northline.${new URL(buildApexOrigin()).hostname}`), "northline");
});
