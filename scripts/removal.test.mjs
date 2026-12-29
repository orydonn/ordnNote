import { test } from "node:test";
import assert from "node:assert/strict";
import { exampleWorkspace, normalizeWorkspace } from "../src/app/model.js";
import { planRemoval } from "../src/app/removal.js";

const note = (id, group, fields) => ({ id, group, text: "# " + id, ...fields });
const pin = (id) => ({ id, x: 10, y: 20 });
const emptyHistory = { stack: [], pos: -1 };

test("a project includes archived documents and chooses the first surviving tab to the right", () => {
  const left = note("left", "Лево", { text: "# Ссылка\n[[a]]" });
  const right = note("right", "Право", {
    kind: "canvas",
    drawing: JSON.stringify({ elements: [{ link: "ordnnote://note/b" }] }),
  });
  const old = note("old", "Лево", { kind: "kanban" });
  const last = note("last", "Право");
  const data = normalizeWorkspace({
    notes: [
      note("c", "Проект", { kind: "canvas" }),
      left,
      note("board", "Проект", { kind: "kanban" }),
      note("b", "Проект"),
      old,
      right,
      note("a", "Проект"),
      last,
    ],
    prefs: {
      folded: ["Проект", "Лево", "Право"],
      archived: ["board", "old"],
      tabs: ["a", "left", "b", "c", "right", "last"],
      activeId: "b",
      kanbans: { board: { view: "table" }, old: { view: "board" } },
      graph: { pins: ["a", "old", "board", "right"].map(pin), centerId: "b", arrows: true },
      plots: { expressions: [{ id: "b", text: "x" }] },
    },
  });
  const history = {
    stack: ["left", "a", "left", "right", "b", "c", "right", "last", "a", "last", "left"],
    pos: 4,
  };
  const target = { group: "Проект" };
  const before = structuredClone({ data, history, target });
  const result = planRemoval(data, history, target);
  assert.deepEqual({ data, history, target }, before);
  assert.deepEqual(result.ids, ["c", "board", "b", "a"]);
  const { notes, prefs } = result.data;
  const survivors = [left, old, right, last];
  assert.equal(notes.length, survivors.length);
  notes.forEach((item, i) => assert.equal(item, survivors[i]));
  assert.deepEqual(prefs.groups, ["Лево", "Право"]);
  assert.deepEqual(prefs.folded, ["Лево"]);
  assert.deepEqual(prefs.archived, ["old"]);
  assert.deepEqual(prefs.tabs, ["left", "right", "last"]);
  assert.equal(prefs.activeId, "right");
  assert.deepEqual(prefs.kanbans, { old: { view: "board" } });
  assert.deepEqual(prefs.graph, { pins: [pin("old"), pin("right")], arrows: true });
  assert.equal(prefs.plots, data.prefs.plots);
  assert.deepEqual(result.history, { stack: ["left", "right", "last", "left"], pos: 1 });
});

test("removing an inactive tab preserves the current visit and leaves empty folders folded", () => {
  const data = normalizeWorkspace({
    notes: [note("a", "А"), note("b", "Б", { kind: "kanban" }), note("c", "А")],
    prefs: {
      activeId: "a",
      tabs: ["a", "b", "c"],
      folded: ["А", "Б"],
      kanbans: { b: { view: "table" } },
      graph: { centerId: "a", pins: [pin("b")] },
    },
  });
  const history = { stack: ["a", "b", "c", "a", "b", "c"], pos: 3 };
  const result = planRemoval(data, history, { id: "b" });
  assert.deepEqual(result.ids, ["b"]);
  assert.deepEqual(result.data.prefs, {
    ...data.prefs,
    tabs: ["a", "c"],
    kanbans: {},
    graph: { centerId: "a", pins: [] },
  });
  assert.deepEqual(result.history, { stack: ["a", "c", "a", "c"], pos: 2 });

  const folder = planRemoval(result.data, result.history, { group: "Б" });
  assert.deepEqual(folder.ids, []);
  assert.deepEqual(folder.data.prefs, { ...result.data.prefs, groups: ["А"], folded: ["А"] });
  assert.deepEqual(folder.history, result.history);
});

test("closing the active canvas prefers the left tab, then the first document outside the archive", () => {
  const notes = [note("old", "А"), note("a", "А"), note("b", "Б"), note("x", "Х", { kind: "canvas" })];
  for (const [tabs, activeId, folded] of [
    [["a", "b", "x"], "b", ["А", "Х"]],
    [["x"], "a", ["Б", "Х"]],
  ]) {
    const prefs = { archived: ["old"], tabs, activeId: "x", folded: ["А", "Б", "Х"] };
    const data = normalizeWorkspace({ notes, prefs });
    const result = planRemoval(data, { stack: ["x"], pos: 0 }, { id: "x" });
    assert.equal(result.data.prefs.activeId, activeId);
    assert.deepEqual(result.data.prefs.tabs, tabs.length === 1 ? ["a"] : ["a", "b"]);
    assert.deepEqual(result.data.prefs.folded, folded);
    assert.deepEqual(result.history, { stack: [activeId], pos: 0 });
  }
});

test("an archive-only library has no current visit and reused example IDs inherit no old settings", () => {
  const data = normalizeWorkspace({
    notes: [note("n0", "А"), note("n1", "А", { kind: "kanban" })],
    prefs: {
      archived: ["n1"],
      kanbans: { n1: { view: "table" } },
      graph: { pins: ["n0", "n1", "n2"].map(pin), distance: 80 },
    },
  });
  const archived = planRemoval(data, { stack: ["n0"], pos: 0 }, { id: "n0" });
  assert.deepEqual(archived.history, emptyHistory);
  assert.equal(archived.data.prefs.activeId, null);
  assert.deepEqual(archived.data.prefs.tabs, []);
  assert.deepEqual(archived.data.prefs.archived, ["n1"]);
  const empty = planRemoval(archived.data, archived.history, { id: "n1" });
  assert.deepEqual(empty.data.notes, []);
  assert.deepEqual(empty.data.prefs.groups, ["А"]);
  assert.deepEqual(empty.data.prefs.archived, []);
  assert.deepEqual(empty.history, emptyHistory);
  const sample = exampleWorkspace();
  const reopened = normalizeWorkspace({
    notes: sample.notes,
    prefs: { ...empty.data.prefs, ...sample.prefs },
  });
  assert.equal(reopened.prefs.activeId, "n0");
  assert.deepEqual(reopened.prefs.kanbans, {});
  assert.deepEqual(reopened.prefs.graph, { pins: [], distance: 80 });
  assert.deepEqual(planRemoval(reopened, { stack: ["n0"], pos: 0 }, { id: "n0" }).ids, ["n0"]);
});

test("an empty project can be removed once even when the library contains no documents", () => {
  const data = normalizeWorkspace({ notes: [], prefs: { groups: ["А", "Б"], folded: ["А", "Б"] } });
  const target = { group: "А" };
  const result = planRemoval(data, emptyHistory, target);
  assert.deepEqual(result.ids, []);
  assert.deepEqual(result.data.prefs, { ...data.prefs, groups: ["Б"], folded: ["Б"] });
  assert.deepEqual(result.history, emptyHistory);
  assert.throws(() => planRemoval(result.data, result.history, target), /Проект не найден/);
});

test("reject malformed, ambiguous and stale targets before removing anything", () => {
  const data = normalizeWorkspace({ notes: [note("a", "А")], prefs: {} });
  const history = { stack: ["a"], pos: 0 };
  for (const target of [
    undefined,
    null,
    "a",
    [],
    {},
    { id: 1 },
    { id: "" },
    { group: " " },
    { group: null },
    { id: "a", group: "А" },
    { id: "a", extra: true },
    { group: "А", id: undefined },
    { text: "# a" },
    { id: "missing" },
    { group: "а" },
    Object.create({ id: "a" }),
  ])
    assert.throws(() => planRemoval(data, history, target), /[а-яё]/i);
});
