import assert from "node:assert/strict";
import { test } from "node:test";
import { isRowInUseError } from "./row-in-use";

test("finds the Postgres code on the error or its cause", () => {
  const pgError = Object.assign(new Error("fk"), { code: "23503" });
  assert.equal(isRowInUseError(pgError), true);
  assert.equal(isRowInUseError(new Error("query", { cause: pgError })), true);
  assert.equal(isRowInUseError({ code: "23001" }), true);
});

test("ignores other errors", () => {
  assert.equal(isRowInUseError(new Error("offline")), false);
  assert.equal(isRowInUseError({ code: "23505" }), false);
  assert.equal(isRowInUseError(null), false);
});
