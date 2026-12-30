import assert from "node:assert/strict";
import { test } from "node:test";
import type { ErrorEvent } from "@sentry/nextjs";
import { scrubEvent, scrubText } from "./scrub";

test("drops the values Drizzle puts in a failed query message", () => {
  const out = scrubText(
    'Failed query: insert into "users" values ($1, $2)\nparams: ed@test.test,Ed\nSmith'
  );
  assert.equal(
    out,
    'Failed query: insert into "users" values ($1, $2)\nparams: [removed]'
  );
});

test("drops emails, link tokens, query strings and echoed values", () => {
  assert.equal(scrubText("No user a.b+c@test.co.uk here"), "No user [email] here");
  assert.equal(
    scrubText("https://nydac.logiparty.com/invite/abc123?x=1"),
    "https://nydac.logiparty.com/invite/[token]"
  );
  assert.equal(scrubText("/reset-password/abc123"), "/reset-password/[token]");
  assert.equal(scrubText("/dashboard/jobs?q=Jane+Doe"), "/dashboard/jobs");
  assert.equal(
    scrubText('invalid input syntax for type uuid: "Jane Doe"'),
    'invalid input syntax for type uuid: "[removed]"'
  );
});

test("keeps ordinary messages and file paths readable", () => {
  for (const text of [
    "Cannot read properties of undefined (reading 'id')",
    "/var/task/node_modules/@neondatabase/serverless/index.js",
    "app/(tenant)/dashboard/jobs/[id]/page.tsx",
  ]) {
    assert.equal(scrubText(text), text);
  }
});

test("an event keeps its trace and tags but no personal data", () => {
  const event = {
    type: undefined,
    user: { email: "ed@test.test", ip_address: "1.2.3.4" },
    breadcrumbs: [{ message: "invite link /invite/abc123" }],
    extra: { form: "Jane" },
    server_name: "host",
    tags: { org_slug: "nydac" },
    contexts: {
      nextjs: { request_path: "/invite/abc123?email=ed@test.test" },
      state: { value: "Jane" },
    },
    request: {
      method: "POST",
      url: "https://nydac.logiparty.com/login?email=ed@test.test",
      headers: { cookie: "session=abc123" },
      cookies: { session: "abc123" },
      data: "Jane",
      query_string: "email=ed@test.test",
    },
    exception: {
      values: [
        {
          type: "Error",
          value: "boom for ed@test.test",
          stacktrace: { frames: [{ filename: "app/page.tsx", lineno: 7 }] },
        },
      ],
    },
  } as unknown as ErrorEvent;

  const out = scrubEvent(event);
  assert.doesNotMatch(JSON.stringify(out), /ed@test|abc123|Jane|1\.2\.3\.4|cookie/);
  assert.equal(out.tags?.org_slug, "nydac");
  assert.equal(out.exception?.values?.[0].value, "boom for [email]");
  assert.equal(out.exception?.values?.[0].stacktrace?.frames?.[0].lineno, 7);
  assert.equal(out.request?.url, "https://nydac.logiparty.com/login");
});
