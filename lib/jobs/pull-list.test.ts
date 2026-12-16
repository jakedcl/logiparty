import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildPullListSections } from "./pull-list";

describe("buildPullListSections", () => {
  it("sorts each section by SKU then name", () => {
    const sections = buildPullListSections([
      {
        id: "1",
        itemType: "org",
        itemName: "Zebra Cart",
        itemSku: "B-2",
        quantityAssigned: 1,
      },
      {
        id: "2",
        itemType: "org",
        itemName: "Alpha Cart",
        itemSku: "A-1",
        quantityAssigned: 2,
      },
      {
        id: "3",
        itemType: "org",
        itemName: "Alpha Spare",
        itemSku: "A-1",
        quantityAssigned: 1,
      },
    ]);

    assert.equal(sections.org.length, 3);
    assert.deepEqual(
      sections.org.map((r) => r.itemSku),
      ["A-1", "A-1", "B-2"]
    );
    assert.equal(sections.org[1]!.itemName, "Alpha Spare");
    assert.equal(sections.client.length, 0);
  });

  it("groups org and client lines into separate sections", () => {
    const sections = buildPullListSections([
      {
        id: "c1",
        itemType: "client",
        itemName: "Client Crate",
        itemSku: "CL-9",
        quantityAssigned: 4,
      },
      {
        id: "o1",
        itemType: "org",
        itemName: "Dolly",
        itemSku: "ORG-1",
        quantityAssigned: 6,
      },
    ]);

    assert.equal(sections.org.length, 1);
    assert.equal(sections.org[0]!.quantityAssigned, 6);
    assert.equal(sections.client.length, 1);
    assert.equal(sections.client[0]!.itemSku, "CL-9");
  });

  it("includes category when provided", () => {
    const sections = buildPullListSections([
      {
        id: "1",
        itemType: "org",
        itemName: "Cable",
        itemSku: "CBL",
        quantityAssigned: 10,
        category: "Power",
      },
    ]);

    assert.equal(sections.org[0]!.category, "Power");
  });
});