import { test } from "node:test";
import assert from "node:assert/strict";
import { exampleWorkspace, normalizeWorkspace, validGroup, withTitle } from "../src/app/model.js";

test("empty vault stays empty, including after archiving the last note", () => {
  const fresh = normalizeWorkspace({ notes: [], prefs: {} });
  assert.equal(fresh.prefs.activeId, null);
  assert.deepEqual(fresh.notes, []);
  const { notes, prefs } = exampleWorkspace();
  const ids = notes.map((n) => n.id);
  const reopened = normalizeWorkspace({ notes, prefs: { ...prefs, archived: [...ids, "missing", ids[0]] } });
  assert.equal(reopened.prefs.activeId, null);
  assert.deepEqual(reopened.prefs.tabs, []);
  assert.deepEqual(reopened.prefs.archived, ids);
  assert.deepEqual(reopened.notes, notes);
});

test("reopen older libraries with valid tabs, groups and folded state", () => {
  const { notes } = exampleWorkspace();
  const initial = {
    tabs: ["n1", "n1", "n0", "missing"],
    activeId: "n0",
    folded: ["Студия", "Заказы"],
    archived: ["n0"],
  };
  const { prefs } = normalizeWorkspace({ notes, prefs: initial });
  assert.deepEqual(prefs.tabs, ["n1"]);
  assert.deepEqual(prefs.folded, ["Студия"]);
  assert.equal(prefs.activeId, "n1");
  assert.deepEqual(prefs.groups, [...new Set(notes.map((n) => n.group))]);
});

test("renaming retains plain text, blank lines, Markdown heading level and body", () => {
  for (const [before, after] of [
    ["# Прежнее\n\nТекст", "# Имя\n\nТекст"],
    ["\n## Старое\r\nСодержание", "\n## Имя\r\nСодержание"],
    ["Фраза\nв две строки", "# Имя\n\nФраза\nв две строки"],
    ["#тег", "# Имя\n\n#тег"],
    ["    # comment", "# Имя\n\n    # comment"],
    ["", "# Имя\n\n"],
  ])
    assert.equal(withTitle(before, "Имя"), after);
});

test("reject non-folder names before saving", () => {
  for (const bad of [null, 1, ".hidden", "../outside", "a:b", "a/b", "a\\b", " ", "я".repeat(111)])
    assert.equal(validGroup(bad), false);
  assert.equal(validGroup("Заметки 2027"), true);
});
