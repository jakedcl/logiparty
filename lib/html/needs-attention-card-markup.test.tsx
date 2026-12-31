import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { NeedsAttentionCard } from "@/components/dashboard/needs-attention-card";
import type { NotificationItem } from "@/lib/actions/notifications";
import { markupHasNestedAnchors } from "./nested-anchors";

const sample: NotificationItem = {
  id: "draft:job-1",
  kind: "draft_request",
  title: "Client job request",
  detail: "Harbor Events",
  href: "/dashboard/jobs/job-1",
  createdAt: new Date("2026-12-17T17:00:00.000Z"),
};

describe("NeedsAttentionCard markup", () => {
  it("mobile cards do not nest <a> inside <a>", () => {
    const html = renderToStaticMarkup(
      <NeedsAttentionCard items={[sample]} timeZone="America/New_York" totalCount={1} limit={5} />
    );
    assert.equal(
      markupHasNestedAnchors(html),
      false,
      "mobile list must not wrap a link card around footer action links"
    );
  });
});