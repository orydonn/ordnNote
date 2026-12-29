import { test } from "node:test";
import assert from "node:assert/strict";
import { patchSince, changedSpan } from "../src/app/changes.js";

test("workspace changes send only updated rows, order and preferences as needed", () => {
  const a = { id: "a", text: "one" },
    b = { id: "b", text: "two" },
    c = { id: "c", text: "three" };
  const snapshot = { notes: [a, b], prefs: {} };
  const b2 = { ...b, text: "new" };
  const prefs = { canvas: { cards: [] } };
  assert.deepEqual(patchSince(snapshot, { ...snapshot, prefs }), { notes: [], prefs });
  assert.deepEqual(patchSince(snapshot, { ...snapshot, notes: [a, b2] }), { notes: [b2] });
  assert.deepEqual(patchSince(snapshot, { notes: [c, a, b2], prefs }), {
    notes: [c, b2],
    order: ["c", "a", "b"],
    prefs,
  });
});

test("board changes preserve the rest of the editor document", () => {
  assert.deepEqual(changedSpan("n\n- [ ] text", "n\n- [x] text"), { from: 5, to: 6, insert: "x" });
  assert.deepEqual(changedSpan("abc", "ab"), { from: 2, to: 3, insert: "" });
  assert.deepEqual(changedSpan("", "ab"), { from: 0, to: 0, insert: "ab" });
});
