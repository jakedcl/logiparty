import assert from "node:assert/strict";
import { it } from "node:test";
import {
  buildApexOrigin,
  buildTenantOrigin,
  getNorthlinePublicDemoHost,
  getOrgSlugFromHost,
  isNorthlinePublicDemoHost,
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

it("keeps sandbox Auth.js and email links on the sandbox host", async (context) => {
  const { authRedirectCallback } = await import("../auth/redirect");
  const { buildPasswordResetUrl } = await import("../auth/password-reset-url");
  const { buildInviteUrl } = await import("../email/send-invite");
  const { tenantAbsoluteUrl } = await import("../email/notify");

  const before = process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
  context.after(() => {
    if (before === undefined) delete process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
    else process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST = before;
  });

  const host = "qa-example.vercel.app";
  const prodApex = "https://logiparty.com";
  // Env value written with a scheme and trailing slash still matches.
  process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST = `https://${host}/`;
  assert.equal(getOrgSlugFromHost(host), "northline");
  assert.equal(getOrgSlugFromHost(`${host}:443`), "northline");
  assert.equal(authRedirectCallback({ url: "/dashboard", baseUrl: prodApex }), `https://${host}/dashboard`);
  assert.equal(
    authRedirectCallback({ url: "https://northline.logiparty.com/dashboard", baseUrl: prodApex }),
    `https://${host}`
  );
  assert.equal(
    authRedirectCallback({ url: `https://${host}/portal`, baseUrl: prodApex }),
    `https://${host}/portal`
  );
  assert.equal(buildPasswordResetUrl("tok", "northline"), `https://${host}/reset-password/tok`);
  assert.equal(buildInviteUrl("tok", "northline"), `https://${host}/invite/tok`);
  assert.equal(tenantAbsoluteUrl("northline", "/dashboard"), `https://${host}/dashboard`);

  delete process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
  assert.equal(authRedirectCallback({ url: "/dashboard", baseUrl: prodApex }), `${prodApex}/dashboard`);
  assert.equal(
    authRedirectCallback({ url: "https://northline.logiparty.com/dashboard", baseUrl: prodApex }),
    "https://northline.logiparty.com/dashboard"
  );
  assert.equal(buildTenantOrigin("northline"), "https://northline.logiparty.com");
});

it("treats every comma-separated public demo host as the demo, primary first", (context) => {
  const before = process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_HOST;
  context.after(() => {
    if (before === undefined) delete process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_HOST;
    else process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_HOST = before;
  });

  process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_HOST =
    "demo-example.vercel.app, https://try.example.com/";
  assert.equal(getNorthlinePublicDemoHost(), "demo-example.vercel.app");
  assert.equal(isNorthlinePublicDemoHost("demo-example.vercel.app"), true);
  assert.equal(isNorthlinePublicDemoHost("TRY.example.com:443"), true);
  assert.equal(isNorthlinePublicDemoHost("other.example.com"), false);
  // Demo hosts never resolve to a tenant slug.
  assert.equal(getOrgSlugFromHost("try.example.com"), null);
  assert.equal(buildApexOrigin(), "https://demo-example.vercel.app");

  // Single-host config behaves as before.
  process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_HOST = "demo-example.vercel.app";
  assert.equal(isNorthlinePublicDemoHost("demo-example.vercel.app"), true);
  assert.equal(isNorthlinePublicDemoHost("try.example.com"), false);

  delete process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_HOST;
  assert.equal(isNorthlinePublicDemoHost("try.example.com"), false);
});
