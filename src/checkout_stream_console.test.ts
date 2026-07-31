import assert from "node:assert/strict";
import test from "node:test";
import { displayDelta } from "./checkout_stream_console.ts";

test("indents a streamed checkout answer after each line break", () => {
  assert.equal(displayDelta("Check the tax label.\nThen show the total."), "Check the tax label.\n    Then show the total.");
});
