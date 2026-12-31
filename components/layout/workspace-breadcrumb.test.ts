import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pageLabel } from "./workspace-breadcrumb";

describe("pageLabel", () => {
  it("does not turn a UUID slug into spaced hex", () => {
    const id = "6c48e3bc-643a-425c-8d48-10e32a8a628a";
    assert.equal(pageLabel(`/dashboard/quotes/${id}`), "Quote");
    assert.equal(pageLabel(`/dashboard/invoices/${id}`), "Invoice");
    assert.equal(pageLabel(`/dashboard/jobs/${id}`), "Job");
    assert.equal(pageLabel(`/dashboard/my-jobs/${id}`), "My job");
    assert.equal(
      pageLabel(`/dashboard/quotes/${id}`).includes("6c48e3bc"),
      false
    );
  });
});
