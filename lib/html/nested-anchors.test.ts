import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { markupHasNestedAnchors } from "./nested-anchors";

describe("markupHasNestedAnchors", () => {
  it("detects nested anchors", () => {
    assert.equal(
      markupHasNestedAnchors('<a href="/x"><span><a href="/y">inner</a></span></a>'),
      true
    );
  });

  it("allows adjacent anchors", () => {
    assert.equal(
      markupHasNestedAnchors('<a href="/x">one</a><a href="/y">two</a>'),
      false
    );
  });
});