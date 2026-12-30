import test from "node:test";
import assert from "node:assert/strict";
import { groupChain, inGroup, normalizeWorkspace, validGroupPath } from "../src/app/model.js";
import { layoutFolders, moveDestination, planFolder } from "../src/app/folders.js";
import { planRemoval } from "../src/app/removal.js";

const note = (id, group) => ({ id, group, text: "# " + id, updated: 1 });
const sample = () =>
  normalizeWorkspace({
    notes: [
      note("index", "Дом"),
      note("todo", "Дом/Идеи/План"),
      note("old", "Дом/Идеи"),
      note("b", "Дом/Идеи 2"),
    ],
    prefs: {
      archived: ["old"],
      groups: ["Дом", "Дом/Идеи/Пусто", "Работа/Идеи", "Личное"],
      folded: ["Дом/Идеи/План", "Личное"],
      tabs: ["index", "todo", "b"],
      activeId: "todo",
    },
  });

test("paths retain every parent, including empty ones, and reject unsafe components", () => {
  for (const bad of [
    null,
    1,
    "",
    "/A",
    "A/",
    "A//B",
    "A/.",
    "A/../B",
    "A/ /B",
    "A/.file",
    "A/B:C",
    "A/B\\C",
    "A/" + "ё".repeat(111),
  ])
    assert.equal(validGroupPath(bad), false);
  const deep = Array.from({ length: 70 }, (_, i) => "№" + i).join("/");
  assert.ok(validGroupPath(deep));
  assert.equal(groupChain(deep).length, 70);
  assert.deepEqual(groupChain("A/Б/C"), ["A", "A/Б", "A/Б/C"]);
  assert.ok(inGroup("А/Б/В", "А/Б"));
  assert.equal(inGroup("А/БВ", "А/Б"), false);
  const { prefs } = sample();
  assert.deepEqual(prefs.groups, [
    "Дом",
    "Дом/Идеи",
    "Дом/Идеи/Пусто",
    "Работа",
    "Работа/Идеи",
    "Личное",
    "Дом/Идеи/План",
    "Дом/Идеи 2",
  ]);
});

test("moving and renaming a whole branch preserves archived notes, empty folders, tabs and folds", () => {
  const data = sample();
  const original = structuredClone(data);
  const before = "Дом/Идеи",
    after = "Личное/Идеи";
  const { groups } = data.prefs;
  assert.equal(moveDestination(groups, before, "Личное"), after);
  for (const forbidden of ["Дом", "Работа", "Дом/Идеи", "Дом/Идеи/План", "Нет"])
    assert.equal(moveDestination(groups, before, forbidden), null);
  assert.equal(moveDestination(groups, before, ""), "Идеи");
  assert.equal(planFolder(data, null, "Дом/ИДЕИ"), null);
  assert.equal(planFolder(data, null, "Дом/../Новая"), null);
  assert.equal(planFolder(data, before, "Дом/Идеи/План/Новая"), null);
  assert.equal(planFolder(data, before, "Нет/Новая"), null);
  const next = planFolder(data, before, after);
  assert.deepEqual(original, data);
  assert.deepEqual(
    next.notes.map((n) => n.group),
    ["Дом", "Личное/Идеи/План", after, "Дом/Идеи 2"],
  );
  assert.equal(next.notes[3], data.notes[3]);
  assert.deepEqual(next.prefs.folded, ["Личное/Идеи/План"]);
  assert.ok(next.prefs.groups.includes("Личное/Идеи/Пусто"));
  assert.equal(next.prefs.activeId, "todo");
  assert.deepEqual(next.prefs.archived, ["old"]);
  const renamed = planFolder(next, after, "Личное/Дела");
  assert.deepEqual(
    renamed.notes.map((n) => n.id),
    ["index", "todo", "old", "b"],
  );
  assert.equal(renamed.notes[1].group, "Личное/Дела/План");
  assert.equal(renamed.notes[2].group, "Личное/Дела");
  const child = planFolder(renamed, null, "Личное/Дела/План/Материалы");
  assert.deepEqual(child.prefs.folded, []);
  assert.equal(child.notes, renamed.notes);
});

test("confirmed deletion covers only the requested subtree and its archived files", () => {
  const data = sample();
  const plan = planRemoval(data, { stack: ["index", "todo", "b"], pos: 1 }, { group: "Дом/Идеи" });
  assert.deepEqual(plan.ids, ["todo", "old"]);
  assert.deepEqual(plan.data.prefs.groups, ["Дом", "Работа", "Работа/Идеи", "Личное", "Дом/Идеи 2"]);
  assert.deepEqual(plan.data.prefs.folded, ["Личное"]);
  assert.equal(plan.data.prefs.activeId, "b");
  assert.deepEqual(plan.data.prefs.archived, []);
  assert.deepEqual(plan.data.prefs.tabs, ["index", "b"]);
});

test("sidebar computes exact offsets for folded and virtualized subtrees", () => {
  const notes = [
    note("root", "P"),
    ...Array.from({ length: 500 }, (_, i) => note("n" + i, "P/C/F")),
    note("end", "Q"),
  ];
  const { prefs } = normalizeWorkspace({ notes, prefs: { activeId: "n499" } });
  const tree = layoutFolders(notes, prefs);
  assert.equal(tree.activeTop, 45 + 3 * 34 + 499 * 32);
  assert.equal(tree.byGroup.get("P").count, 501);
  assert.equal(tree.byGroup.get("P").itemsTop, tree.activeTop + 32);
  assert.equal(tree.total, 45 + 4 * 34 + 502 * 32 + 5);
  const folded = layoutFolders(notes, { ...prefs, folded: ["P/C"] });
  assert.equal(folded.activeTop, undefined);
  assert.equal(folded.byGroup.get("P/C/F").top, undefined);
  assert.equal(folded.byGroup.get("P").count, 501);
  assert.equal(folded.total, 45 + 3 * 34 + 2 * 32 + 5);
});
