const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { createVault } = require("../vault.cjs");

function fixture(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ordnnote-vault-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = path.join(temp, "notes");
  const vault = createVault(root);
  return {
    root,
    vault,
    temp,
    index: path.join(root, ".ordnnote.json"),
    dir: path.join(root, "Студия"),
    file: path.join(root, "Студия", "Свет.md"),
  };
}
const note = (id = "a", text = "# Свет\n\n- [ ] Лампа") => ({
  id,
  group: "Студия",
  text,
  star: false,
  updated: 1700000000000,
});
const state = (...notes) => ({ notes, prefs: { activeId: notes[0]?.id, tabs: notes.map((n) => n.id) } });
const read = (f) => fs.readFileSync(f, "utf8");
const kanban = { ...note("k", "# Свет\n\n- [ ] Кабель <!-- ordn:doing -->\n- [x] Лампа"), kind: "kanban" };
const scene = { type: "excalidraw", version: 2, elements: [], files: {}, appState: {} };
const canvas = {
  ...note("c", "# Свет\r\n\r\n[[Лампа]]"),
  kind: "canvas",
  drawing: JSON.stringify(scene, null, 2) + "\r\n",
};
const secondScene = JSON.stringify({ ...scene, elements: [{ type: "text", text: "Эскиз" }] });

test("exact UTF-8 markdown, prefs, ordering and stable names after edits", (t) => {
  const { root, vault, index, file } = fixture(t);
  assert.deepEqual(vault.load(), { notes: [], prefs: {} });
  const data = state(note("aa-2", "# Свет\r\n\r\n**Жирный**\r\n\t[[Папка]] 🤍  \r\n"), note("b", ""));
  data.prefs.settings = { zoom: 1.5 };
  vault.save(data);
  assert.equal(read(file), data.notes[0].text);
  assert.ok(!read(index).includes("Жирный"));
  const reader = createVault(root);
  const loaded = reader.load();
  assert.deepEqual(loaded, data);
  const ino = fs.statSync(file).ino;
  loaded.notes[0].star = true;
  reader.save(loaded);
  assert.equal(fs.statSync(file).ino, ino, "star should not rewrite markdown");
  loaded.notes[0].text += "\n~~цвет~~";
  loaded.notes.reverse();
  reader.save(loaded);
  assert.equal(read(file), loaded.notes[1].text);
  assert.deepEqual(createVault(root).load(), loaded);
});

test("old indexes accept typed documents without embedding Markdown or drawings", (t) => {
  const { root, vault, index, dir, file } = fixture(t);
  const { text, ...metadata } = note();
  fs.mkdirSync(dir);
  fs.writeFileSync(file, text);
  const original = { ...metadata, file: "Свет.md" };
  fs.writeFileSync(index, JSON.stringify({ notes: [original], prefs: { zoom: 2 } }));
  assert.deepEqual(vault.load(), { notes: [note()], prefs: { zoom: 2 } });
  const migrated = { ...canvas, id: "m", text: "# Доска", drawing: secondScene };
  vault.patch({ notes: [kanban, canvas, migrated], order: ["a", "k", "c", "m"] });
  assert.equal(read(file), text);
  assert.equal(read(path.join(dir, "Свет (2).md")), kanban.text);
  assert.equal(read(path.join(dir, "Свет.excalidraw")), canvas.drawing);
  assert.equal(read(path.join(dir, "Доска.excalidraw")), secondScene);
  assert.deepEqual(JSON.parse(read(index)).notes, [
    original,
    { ...metadata, id: "k", kind: "kanban", file: "Свет (2).md" },
    { ...metadata, id: "c", kind: "canvas", file: "Свет.excalidraw", text: canvas.text },
    { ...metadata, id: "m", kind: "canvas", file: "Доска.excalidraw", text: migrated.text },
  ]);
  const data = createVault(root).load();
  assert.deepEqual(data, { notes: [note(), kanban, canvas, migrated], prefs: { zoom: 2 } });
  data.notes[3].drawing = canvas.drawing;
  vault.save(data);
  assert.equal(read(path.join(dir, "Доска.excalidraw")), canvas.drawing);
  assert.deepEqual(createVault(root).load(), data);
});

test("canvas links, copies, edits and moves preserve drawings and colliding paths", (t) => {
  const { root, vault, dir } = fixture(t);
  fs.mkdirSync(dir);
  const unrelated = path.join(dir, "Свет.excalidraw");
  fs.writeFileSync(unrelated, "external");
  vault.save(state(canvas));
  const file = path.join(dir, "Свет (2).excalidraw");
  const ino = fs.statSync(file).ino;
  const linked = { ...canvas, text: canvas.text + "\n[[Смета]]", star: true };
  vault.patch({ notes: [linked] });
  assert.equal(fs.statSync(file).ino, ino);
  const copy = { ...linked, id: "copy" };
  vault.patch({ notes: [copy], order: ["copy", "c"] });
  const copied = path.join(dir, "Свет (3).excalidraw");
  assert.equal(read(copied), canvas.drawing);
  const edited = { ...copy, drawing: JSON.stringify({ ...scene, elements: [{ id: "line" }] }) };
  vault.patch({ notes: [edited] });
  assert.equal(read(copied), edited.drawing);
  assert.equal(read(file), canvas.drawing);
  const renamed = { ...edited, text: "# Новое имя\n[[Свет]]" };
  vault.patch({ notes: [renamed] });
  assert.equal(fs.existsSync(copied), false);
  const moved = { ...renamed, group: "Личное" };
  vault.save(state(moved, linked));
  assert.equal(fs.existsSync(path.join(dir, "Новое имя.excalidraw")), false);
  assert.equal(read(path.join(root, moved.group, "Новое имя.excalidraw")), edited.drawing);
  assert.equal(read(unrelated), "external");
  assert.deepEqual(createVault(root).load(), state(moved, linked));
});

test("save and patch reject type changes and invalid drawings without modifying existing documents", (t) => {
  const { root, vault, index } = fixture(t);
  const data = state(note(), kanban, canvas);
  vault.save(data);
  const raw = read(index);
  for (const change of [{ ...kanban, id: "a" }, note("k"), { ...kanban, id: "c" }, { ...canvas, id: "k" }]) {
    const updated = data.notes.map((row) => (row.id === change.id ? change : row));
    assert.throws(() => vault.save(state(...updated)), /тип документа/);
    assert.throws(() => vault.patch({ notes: [change] }), /тип документа/);
  }
  for (const bad of [
    { ...note(), kind: "unknown" },
    { ...kanban, drawing: canvas.drawing },
    { ...canvas, text: "# \n[[Нет имени]]" },
    { ...canvas, drawing: undefined },
    { ...canvas, drawing: scene },
    { ...canvas, drawing: "{" },
    { ...canvas, drawing: "null" },
    { ...canvas, drawing: JSON.stringify({ ...scene, version: 1 }) },
    { ...canvas, drawing: JSON.stringify({ ...scene, elements: {} }) },
    { ...canvas, drawing: JSON.stringify({ ...scene, files: [] }) },
    { ...canvas, drawing: JSON.stringify({ ...scene, appState: null }) },
    { ...canvas, drawing: JSON.stringify({ type: "ordn-legacy", board: [] }) },
  ]) {
    assert.throws(() => vault.patch({ notes: [bad] }));
  }
  assert.throws(() => vault.save(state(...data.notes, { ...canvas, id: "new", drawing: "{}" })));
  assert.equal(read(index), raw);
  assert.deepEqual(createVault(root).load(), data);
});

test("external drawing conflicts are detected and damaged JSON reloads verbatim until repaired", (t) => {
  const { root, vault, dir } = fixture(t);
  const file = path.join(dir, "Свет.excalidraw");
  vault.save(state(canvas, kanban));
  const damaged = '{ "type": "excalidraw", "elements": [\r\n';
  fs.writeFileSync(file, damaged);
  assert.throws(() => vault.patch({ notes: [{ ...canvas, star: true }] }), /вне приложения/);
  assert.throws(() => vault.save(state({ ...canvas, drawing: secondScene }, kanban)), /вне приложения/);
  assert.throws(() => vault.patch({ notes: [{ ...canvas, text: "# Новое имя" }] }), /вне приложения/);
  const data = vault.load();
  assert.deepEqual(data.notes[0], { ...canvas, drawing: damaged });
  data.notes[1].text += "\n- [ ] Торшер";
  vault.save(data);
  vault.patch({ notes: [{ ...data.notes[0], star: true }] });
  assert.equal(read(file), damaged);
  assert.throws(() => vault.patch({ notes: [{ ...canvas, drawing: "{}" }] }));
  const repaired = { ...canvas, updated: canvas.updated + 1 };
  vault.patch({ notes: [repaired] });
  assert.throws(() => vault.patch({ notes: [canvas] }), /Устаревшая/);
  assert.deepEqual(createVault(root).load(), state(repaired, data.notes[1]));
  fs.unlinkSync(file);
  assert.throws(() => createVault(root).load(), /Не найдена/);
});

test("typed indexes enforce file extensions, canvas metadata and symlink protection", (t) => {
  const { vault, root, index, dir, temp } = fixture(t);
  vault.save(state(canvas, kanban));
  const data = JSON.parse(read(index));
  const [drawing, board] = data.notes;
  for (const row of [
    { ...drawing, file: board.file },
    { ...drawing, text: undefined },
    { ...drawing, drawing: canvas.drawing },
    { ...board, kind: "unknown" },
    { ...board, file: drawing.file },
  ]) {
    fs.writeFileSync(index, JSON.stringify({ notes: [row], prefs: {} }));
    assert.throws(() => createVault(root).load());
  }
  fs.writeFileSync(index, JSON.stringify(data));
  const file = path.join(dir, drawing.file);
  const outside = path.join(temp, "outside.excalidraw");
  fs.renameSync(file, outside);
  fs.symlinkSync(outside, file);
  assert.throws(() => createVault(root).load(), /Небезопасный/);
  assert.throws(() => vault.patch({ notes: [{ ...canvas, drawing: secondScene }] }), /Небезопасный/);
  assert.equal(read(outside), canvas.drawing);
});

test("the first nonempty line is the filename, with or without a Markdown heading", (t) => {
  const { dir, vault } = fixture(t);
  const data = state(
    note("a", "\n \t\r\n   Текст без заголовка\n## Раздел"),
    note("b", "   \n"),
    note("c", "#\nТекст"),
    note("d", "\n### Заголовок"),
    note("e", "#тег"),
    note("f", "- [ ] Работа <!-- ordn:doing -->"),
  );
  vault.save(data);
  for (const [i, title] of [
    "Текст без заголовка",
    "Без названия",
    "Без названия (2)",
    "Заголовок",
    "#тег",
    "- [ ] Работа",
  ].entries()) {
    assert.equal(read(path.join(dir, title + ".md")), data.notes[i].text);
  }
});

test("renames and collisions preserve unrelated files and duplicate titles", (t) => {
  const { root, vault, dir, file } = fixture(t);
  fs.mkdirSync(dir);
  fs.writeFileSync(file, "existing");
  const data = state(
    note(),
    note("b", "# Свет\nвторой"),
    note("c", "#../../"),
    note("d", "# /.././../../"),
    note("e", "# " + "свет💡".repeat(200)),
  );
  vault.save(data);
  assert.equal(fs.readdirSync(dir).length, 6);
  assert.equal(read(path.join(dir, "Свет (2).md")), data.notes[0].text);
  const other = path.join(dir, "Свет (3).md");
  assert.equal(read(other), data.notes[1].text);
  data.notes[0].text = "# Цвет\n";
  vault.save(data);
  assert.equal(read(path.join(dir, "Цвет.md")), "# Цвет\n");
  assert.equal(fs.existsSync(path.join(dir, "Свет (2).md")), false);
  assert.equal(read(other), data.notes[1].text);
  assert.equal(read(file), "existing");
  data.notes[0].group = "Личное";
  vault.save(data);
  assert.equal(read(path.join(root, "Личное", "Цвет.md")), "# Цвет\n");
  assert.equal(fs.existsSync(path.join(dir, "Цвет.md")), false);
  assert.deepEqual(createVault(root).load(), data);
});

test("bad input and dropped IDs fail before any note changes", (t) => {
  const { vault, root, file } = fixture(t);
  const data = state(note());
  vault.save(data);
  for (const bad of [
    { group: ".." },
    { group: "" },
    { group: "../y" },
    { group: "/tmp" },
    { group: "x\\y" },
    { id: "../b" },
    { id: "a" },
    { text: undefined },
    { text: "\ud800" },
    { updated: NaN },
    { star: 1 },
  ]) {
    assert.throws(() => vault.save(state(note("a", "# Свет\nизменено"), { ...note("b"), ...bad })));
  }
  assert.throws(() => vault.save(state()));
  assert.throws(() => vault.save({ ...data, prefs: new Date() }));
  assert.equal(read(file), data.notes[0].text);
  assert.deepEqual(createVault(root).load(), data);
});

test("external edits, missing files and a stale second window", (t) => {
  const { root, vault, file } = fixture(t);
  const data = state(note());
  vault.save(data);
  fs.writeFileSync(file, "# Свет\nвнешние изменения");
  data.notes[0].text = "# Другое имя";
  assert.throws(() => vault.save(data));
  assert.equal(read(file), "# Свет\nвнешние изменения");
  const current = vault.load();
  assert.equal(current.notes[0].text, read(file));
  const other = createVault(root);
  const stale = other.load();
  current.prefs.zoom = 3;
  vault.save(current);
  stale.notes[0].text = "stale";
  assert.throws(() => other.save(stale));
  fs.unlinkSync(file);
  assert.throws(() => vault.load());
});

test("reject symlinked root, group, file, index and traversal in index", (t) => {
  const { vault, root, file, dir, temp, index } = fixture(t);
  const outside = path.join(temp, "outside");
  fs.mkdirSync(outside);
  const fake = path.join(temp, "alias");
  fs.symlinkSync(outside, fake);
  assert.throws(() => createVault(fake));
  fs.symlinkSync(outside, dir);
  assert.throws(() => vault.save(state(note())));
  assert.deepEqual(fs.readdirSync(outside), []);
  fs.unlinkSync(dir);
  vault.save(state(note()));
  const external = path.join(outside, "file.md");
  fs.renameSync(file, external);
  fs.symlinkSync(external, file);
  assert.throws(() => vault.save(state(note("a", "# Свет\nзамена"))));
  assert.throws(() => createVault(root).load());
  assert.equal(read(external), note().text);
  const corrupt = JSON.parse(read(index));
  corrupt.notes[0].file = "../../outside/file.md";
  fs.writeFileSync(index, JSON.stringify(corrupt));
  assert.throws(() => createVault(root).load());
  fs.unlinkSync(index);
  fs.symlinkSync(external, index);
  assert.throws(() => createVault(root).load());
});

test("failed index publication rolls back replacements and uncommitted new paths", (t) => {
  const { root, vault, index, dir } = fixture(t);
  const initial = state(note(), note("b", "# Смета"));
  vault.save(initial);
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (to === index) throw new Error("Cannot publish");
    rename(from, to);
  });
  const next = state(note("a", "# Свет\nправки"), note("b", "# Новая смета"), note("c", "# План"));
  assert.throws(() => vault.save(next), /Cannot publish/);
  assert.deepEqual(createVault(root).load(), initial);
  assert.equal(fs.readdirSync(dir).length, 2);
  assert.equal(fs.readdirSync(root).length, 2);
  t.mock.restoreAll();
  vault.save(next);
  assert.deepEqual(createVault(root).load(), next);
});

test("failed mixed patch restores drawing bytes and rolls back renamed canvases and kanban edits", (t) => {
  const { root, vault, index, dir } = fixture(t);
  const second = { ...canvas, id: "m", text: "# Доска", drawing: secondScene };
  const initial = state(canvas, kanban, second);
  vault.save(initial);
  const patch = {
    notes: [
      { ...canvas, text: "# Свет\n[[Лента]]", drawing: secondScene },
      { ...kanban, text: kanban.text + "\n- [ ] Лента" },
      { ...second, text: "# Схема", drawing: canvas.drawing },
    ],
  };
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (to === index) throw new Error("Cannot publish");
    rename(from, to);
  });
  assert.throws(() => vault.patch(patch), /Cannot publish/);
  t.mock.restoreAll();
  assert.deepEqual(createVault(root).load(), initial);
  assert.equal(fs.existsSync(path.join(dir, "Схема.excalidraw")), false);
  vault.patch(patch);
  assert.deepEqual(createVault(root).load(), state(...patch.notes));
});

test("patch creates notes in the given order and reserves colliding names across batches", (t) => {
  const { root, vault, file, dir, index } = fixture(t);
  const a = note(),
    b = note("b", "# Свет\nвторой"),
    c = note("c", "# свет\nтретий");
  vault.load();
  vault.patch({ notes: [a, b], order: ["b", "a"] });
  assert.equal(read(file), b.text);
  assert.equal(read(path.join(dir, "Свет (2).md")), a.text);
  assert.deepEqual(createVault(root).load(), { notes: [b, a], prefs: {} });
  vault.patch({ notes: [c], order: ["c", "a", "b"], prefs: { activeId: "c" } });
  assert.equal(read(path.join(dir, "свет (3).md")), c.text);
  assert.equal(read(file), b.text);
  assert.deepEqual(createVault(root).load(), { notes: [c, a, b], prefs: { activeId: "c" } });
  assert.ok(JSON.parse(read(index)).notes.every((row) => row.file && !("text" in row)));
});

test("patch preserves omitted state across load, full save, reordered and partial updates", (t) => {
  const { root, vault, file } = fixture(t);
  const a = note(),
    b = note("b", "# Смета");
  const initial = state(a, b);
  vault.save(initial);
  initial.prefs.tabs.length = 0;
  const ino = fs.statSync(file).ino;
  vault.patch({ notes: [], order: ["b", "a"] });
  assert.deepEqual(createVault(root).load(), { notes: [b, a], prefs: state(a, b).prefs });

  const loaded = vault.load();
  loaded.notes[0].text = "unsaved";
  loaded.prefs.tabs.length = 0;
  const starred = { ...a, star: true, updated: a.updated + 1 };
  vault.patch({ notes: [starred], prefs: undefined, order: undefined });
  assert.deepEqual(createVault(root).load(), { notes: [b, starred], prefs: state(a, b).prefs });
  const prefs = { archived: ["b"], settings: { size: 15 } };
  vault.patch({ notes: [], prefs });
  prefs.settings.size = 99;
  const moved = { ...b, group: "Личное", text: "# Другая смета" };
  vault.patch({ notes: [moved] });
  assert.deepEqual(createVault(root).load(), {
    notes: [moved, starred],
    prefs: { archived: ["b"], settings: { size: 15 } },
  });
  assert.equal(fs.statSync(file).ino, ino);
  assert.equal(fs.existsSync(path.join(root, b.group, "Смета.md")), false);
  vault.save(state(starred, moved));
  vault.patch({ notes: [{ ...starred, text: "# Свет\nправки" }] });
  assert.deepEqual(createVault(root).load(), state({ ...starred, text: "# Свет\nправки" }, moved));
});

test("patch rejects malformed rows, invalid prefs and any order other than the complete ID set", (t) => {
  const { root, vault, index, file } = fixture(t);
  const a = note(),
    b = note("b", "# Смета"),
    edit = { ...a, text: "# Свет\nправки" };
  vault.save(state(a));
  const raw = read(index);
  for (const patch of [
    null,
    {},
    { prefs: {} },
    { notes: null },
    { notes: [edit, edit] },
    { notes: [edit, { ...b, group: "../outside" }], order: ["a", "b"] },
    { notes: [{ ...edit, text: "\ud800" }] },
    { notes: [{ ...edit, star: 1 }] },
    { notes: [edit], prefs: null },
    { notes: [edit], prefs: new Date() },
    { notes: [edit], order: null },
    { notes: [edit], order: "a" },
    { notes: [b] },
    { notes: [b], order: ["b"] },
    { notes: [b], order: ["a"] },
    { notes: [edit], order: ["a", "a"] },
    { notes: [edit], order: ["a", "unknown"] },
    { notes: [], order: [] },
  ]) {
    assert.throws(() => vault.patch(patch));
  }
  assert.equal(read(index), raw);
  assert.equal(read(file), a.text);
  vault.patch({ notes: [edit] });
  assert.deepEqual(createVault(root).load(), state(edit));
});

test("stale patches cannot overwrite a newer note, external Markdown or another window's index", (t) => {
  const { root, vault, file } = fixture(t);
  const a = note(),
    edit = { ...a, text: "# Свет\nправки", updated: a.updated + 1 };
  vault.save(state(a));
  const other = createVault(root);
  other.load();
  vault.patch({ notes: [edit] });
  assert.throws(() => vault.patch({ notes: [a] }), /Устаревшая/);
  assert.throws(() => other.patch({ notes: [], prefs: {} }), /другом окне/);
  assert.equal(read(file), edit.text);
  fs.writeFileSync(file, "external");
  assert.throws(() => vault.patch({ notes: [{ ...edit, star: true }] }), /вне приложения/);
  assert.throws(() => vault.patch({ notes: [{ ...edit, text: "# Новое имя" }] }), /вне приложения/);
  vault.patch({ notes: [], prefs: { zoom: 2 } });
  assert.throws(() => vault.patch({ notes: [{ ...edit, text: "# Свет\nновое" }] }), /вне приложения/);
  assert.equal(read(file), "external");
});

test("prefs and single-note patches skip unrelated Markdown and drawings", (t) => {
  const { root, vault, file, index, dir } = fixture(t);
  const a = note(),
    b = note("b", "# Смета");
  vault.save(state(a, b, canvas));
  const ino = fs.statSync(file).ino;
  const open = t.mock.method(fs, "openSync");
  vault.patch({ notes: [], prefs: { activeId: "b" } });
  vault.patch({ notes: [{ ...b, text: "# Смета\nправки" }] });
  const opened = open.mock.calls.map((call) => call.arguments[0]);
  assert.ok(opened.includes(index));
  assert.ok(!opened.includes(file));
  assert.ok(!opened.includes(path.join(dir, "Свет.excalidraw")));
  assert.equal(fs.statSync(file).ino, ino);
  t.mock.restoreAll();
  assert.deepEqual(createVault(root).load(), {
    notes: [a, { ...b, text: "# Смета\nправки" }, canvas],
    prefs: { activeId: "b" },
  });
});

test("failed patch leaves the last committed order, notes and prefs available for retry", (t) => {
  const { root, vault, index } = fixture(t);
  const a = note(),
    b = note("b", "# Смета"),
    c = note("c", "# План");
  const edit = { ...a, text: "# Свет\nправки", updated: a.updated + 1 };
  const patch = { notes: [edit, c], order: ["c", "b", "a"], prefs: { activeId: "c" } };
  vault.save(state(a, b));
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (to === index) throw new Error("Cannot publish");
    rename(from, to);
  });
  assert.throws(() => vault.patch(patch), /Cannot publish/);
  t.mock.restoreAll();
  const starred = { ...b, star: true };
  vault.patch({ notes: [starred] });
  assert.deepEqual(createVault(root).load(), state(a, starred));
  vault.patch(patch);
  assert.deepEqual(createVault(root).load(), { notes: [c, starred, edit], prefs: patch.prefs });
});

test("rollback failure preserves backups, restores other notes and reports the recovery path", (t) => {
  const { root, vault, index, file, dir } = fixture(t);
  const a = note(),
    b = note("b", "# Смета");
  vault.save(state(a, b));
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (to === index) throw new Error("Cannot publish");
    if (from.endsWith("a.old")) throw new Error("Cannot restore");
    rename(from, to);
  });
  const edits = [a, b].map((row) => ({ ...row, text: row.text + "\nправки" }));
  assert.throws(
    () => vault.patch({ notes: edits, prefs: {} }),
    (error) => {
      assert.match(error.message, /Cannot publish.*Cannot restore/);
      const stage = path.join(
        root,
        fs.readdirSync(root).find((name) => name.startsWith(".save-")),
      );
      assert.ok(error.message.includes(stage));
      assert.equal(read(path.join(stage, "a.old")), a.text);
      return true;
    },
  );
  t.mock.restoreAll();
  assert.equal(read(path.join(dir, "Смета.md")), b.text);
  assert.equal(read(file), edits[0].text);
  assert.throws(() => vault.patch({ notes: edits }), /вне приложения/);
  assert.deepEqual(JSON.parse(read(index)).prefs, state(a, b).prefs);
});

test("commits materialize empty folders and apply the byte limit per path component", (t) => {
  const { root, vault, index } = fixture(t);
  const old = { notes: [], prefs: { groups: ["Пустая"] } };
  fs.writeFileSync(index, JSON.stringify(old));
  assert.deepEqual(vault.load(), old);
  assert.ok(!fs.existsSync(path.join(root, "Пустая")));
  vault.patch({ notes: [] });
  assert.deepEqual(fs.readdirSync(path.join(root, "Пустая")), []);

  const long = "я".repeat(110);
  const group = [long, long, ...Array(12).fill("Ещё")].join("/");
  const row = { ...note(), group };
  const prefs = { groups: ["Пустая", group, group + "/Свет.md", group + "/Черновики/Позже"] };
  vault.patch({ notes: [row], order: ["a"], prefs });
  assert.deepEqual(fs.readdirSync(path.join(root, group, "Свет.md")), []);
  assert.deepEqual(fs.readdirSync(path.join(root, group, "Черновики/Позже")), []);
  assert.equal(read(path.join(root, group, "Свет (2).md")), row.text);
  assert.deepEqual(createVault(root).load(), { notes: [row], prefs });
});

test("paths in notes, preferences, removal requests and disk indexes reject unsafe components", async (t) => {
  const { vault, root, index } = fixture(t);
  const initial = state(note());
  vault.save(initial);
  const raw = read(index);
  const saved = JSON.parse(raw);
  const request = { target: { id: "a" }, ids: ["a"], permanent: true };
  for (const group of [
    "/a",
    "a/",
    "a//b",
    "a/ /b",
    "a/./b",
    "a/../b",
    "a/.hidden/b",
    "a/b:c",
    "a/b\\c",
    "a/b\0c",
    "a/\ud800/b",
    "a/" + "я".repeat(110) + "b/c",
    null,
  ]) {
    const prefs = { groups: ["Новая", group] };
    assert.throws(() => vault.patch({ notes: [{ ...note(), group }] }));
    assert.throws(() => vault.patch({ notes: [], prefs }));
    await assert.rejects(vault.remove({ ...request, prefs }));
    await assert.rejects(vault.remove({ ...request, target: { group }, ids: [], prefs: {} }));
    assert.equal(read(index), raw);
    for (const bad of [
      { ...saved, prefs },
      { ...saved, notes: [{ ...saved.notes[0], group }] },
    ]) {
      fs.writeFileSync(index, JSON.stringify(bad));
      assert.throws(() => createVault(root).load());
    }
    fs.writeFileSync(index, raw);
  }
  assert.throws(() => vault.patch({ notes: [], prefs: { groups: "a/b" } }));
  assert.ok(!fs.existsSync(path.join(root, "Новая")));
  assert.deepEqual(createVault(root).load(), initial);
});

const branch = "Студия/План";
const peer = { ...note("peer"), group: branch + " 2" };
function tree(folder = branch) {
  const notes = [
    { ...note(), group: folder },
    { ...kanban, group: folder + "/Работа" },
    { ...canvas, group: folder + "/Работа/Схемы" },
    peer,
  ];
  const groups = ["Студия", folder, notes[1].group, notes[2].group, folder + "/Пустая", peer.group];
  return { notes, prefs: { groups, archived: [canvas.id] } };
}
const removeBranch = {
  target: { group: branch },
  ids: ["c", "k", "a"],
  prefs: { groups: ["Студия", peer.group], archived: [] },
};

test("a branch patch moves documents and empty folders, and rolls back only newly created paths", (t) => {
  const { root, index, vault } = fixture(t);
  const initial = tree();
  vault.save(initial);
  const before = path.join(root, branch);
  fs.mkdirSync(path.join(before, "Чужая"));
  const extra = path.join(before, "Работа/Сторонний.md");
  fs.writeFileSync(extra, "external");

  const moved = tree("Проекты/Архив/Свет");
  moved.prefs.groups.unshift("Проекты", "Проекты/Архив");
  const after = path.join(root, moved.notes[0].group);
  const patch = { notes: moved.notes.slice(0, 3), prefs: moved.prefs };
  fs.mkdirSync(path.join(root, "Проекты"));
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (to === index) throw new Error("Cannot publish");
    rename(from, to);
  });
  assert.throws(() => vault.patch(patch), /Cannot publish/);
  t.mock.restoreAll();
  assert.deepEqual(fs.readdirSync(path.join(root, "Проекты")), []);
  assert.deepEqual(fs.readdirSync(path.join(before, "Пустая")), []);
  assert.deepEqual(createVault(root).load(), initial);

  vault.patch(patch);
  assert.equal(read(extra), "external");
  assert.deepEqual(fs.readdirSync(before).sort(), ["Работа", "Чужая"]);
  assert.deepEqual(fs.readdirSync(path.join(before, "Работа")), ["Сторонний.md"]);
  assert.deepEqual(fs.readdirSync(path.join(after, "Пустая")), []);
  assert.equal(read(path.join(after, "Свет.md")), note().text);
  assert.equal(read(path.join(after, "Работа/Свет.md")), kanban.text);
  assert.equal(read(path.join(after, "Работа/Схемы/Свет.excalidraw")), canvas.drawing);
  assert.deepEqual(createVault(root).load(), moved);

  const renamed = tree("Съёмки");
  vault.patch(renamed);
  assert.ok(!fs.existsSync(path.join(root, "Проекты")));
  assert.deepEqual(createVault(root).load(), renamed);
});

for (const permanent of [false, true]) {
  test(`removing a nested branch requires every ID and preserves siblings and foreign paths (permanent=${permanent})`, async (t) => {
    const { vault, root, temp } = fixture(t);
    const initial = tree();
    vault.save(initial);
    const dir = path.join(root, branch);
    const external = path.join(dir, "Работа/Сторонний.md");
    fs.writeFileSync(external, "external");
    fs.mkdirSync(path.join(dir, "Чужая"));
    const trash = path.join(temp, "trash");
    const trashItem = t.mock.fn(async (item) => {
      assert.equal(path.basename(item), "План");
      fs.renameSync(item, trash);
    });
    const request = { ...removeBranch, permanent };
    for (const ids of [["a"], ["a", "k"], ["a", , "k"], ["a", "k", "k"], ["a", "c", "k", "peer"]])
      await assert.rejects(vault.remove({ ...request, ids }, trashItem), /Состав/);
    await assert.rejects(vault.remove({ ...request, prefs: initial.prefs }, trashItem), /осталась/);
    assert.deepEqual(createVault(root).load(), initial);
    assert.equal(trashItem.mock.callCount(), 0);

    await vault.remove(request, trashItem);
    assert.equal(trashItem.mock.callCount(), permanent ? 0 : 1);
    if (!permanent) {
      assert.deepEqual(fs.readdirSync(trash).sort(), ["Пустая", "Работа", "Свет.md"]);
      assert.deepEqual(fs.readdirSync(path.join(trash, "Пустая")), []);
      assert.deepEqual(fs.readdirSync(path.join(trash, "Работа")).sort(), ["Свет.md", "Схемы"]);
      assert.equal(read(path.join(trash, "Свет.md")), note().text);
      assert.equal(read(path.join(trash, "Работа/Свет.md")), kanban.text);
      assert.equal(read(path.join(trash, "Работа/Схемы/Свет.excalidraw")), canvas.drawing);
    }
    assert.equal(read(external), "external");
    assert.deepEqual(fs.readdirSync(dir).sort(), ["Работа", "Чужая"]);
    assert.deepEqual(fs.readdirSync(path.join(dir, "Работа")), ["Сторонний.md"]);
    assert.deepEqual(createVault(root).load(), { notes: [peer], prefs: request.prefs });
  });
}

test("an empty branch reaches Trash with its known descendants, leaving its parent in place", async (t) => {
  const { root, vault, temp, dir } = fixture(t);
  vault.save({ notes: [], prefs: { groups: ["Студия", branch, branch + "/Пустая/Ещё"] } });
  const trash = path.join(temp, "trash");
  const request = { target: { group: branch }, ids: [], prefs: { groups: ["Студия"] } };
  await vault.remove(request, async (item) => fs.renameSync(item, trash));
  assert.deepEqual(fs.readdirSync(path.join(trash, "Пустая/Ещё")), []);
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.deepEqual(createVault(root).load(), { notes: [], prefs: request.prefs });
});

test("a failed permanent removal restores every level of a branch before a retry", async (t) => {
  const { root, vault, index, dir } = fixture(t);
  const initial = tree();
  vault.save(initial);
  const request = { ...removeBranch, permanent: true };
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (to === index) throw new Error("Cannot publish");
    rename(from, to);
  });
  await assert.rejects(vault.remove(request), /Cannot publish/);
  t.mock.restoreAll();
  assert.deepEqual(createVault(root).load(), initial);
  assert.deepEqual(fs.readdirSync(path.join(root, branch, "Пустая")), []);
  await vault.remove(request);
  assert.deepEqual(fs.readdirSync(dir), ["План 2"]);
  assert.deepEqual(createVault(root).load(), { notes: [peer], prefs: request.prefs });
});

test("an intermediate symlink blocks reads, writes and removal even when the leaf is a real directory", async (t) => {
  const { root, vault, temp, index } = fixture(t);
  const group = branch + "/Работа";
  const row = { ...note(), group };
  vault.save(state(row));
  const raw = read(index);
  const outside = path.join(temp, "outside");
  const parent = path.join(root, branch);
  fs.renameSync(parent, outside);
  fs.symlinkSync(outside, parent);
  const request = { target: { group }, ids: ["a"], prefs: {} };
  const trashItem = t.mock.fn();
  assert.throws(() => createVault(root).load(), /ссылкой/);
  assert.throws(() => vault.patch({ notes: [{ ...row, text: "# Другое" }] }), /ссылкой/);
  assert.throws(() => vault.patch({ notes: [], prefs: { groups: [group + "/Новая"] } }), /ссылкой/);
  await assert.rejects(vault.remove(request, trashItem), /ссылкой/);
  await assert.rejects(vault.remove({ ...request, permanent: true }), /ссылкой/);
  assert.equal(trashItem.mock.callCount(), 0);
  assert.equal(read(index), raw);
  assert.deepEqual(fs.readdirSync(path.join(outside, "Работа")), ["Свет.md"]);
  assert.equal(read(path.join(outside, "Работа/Свет.md")), row.text);
});

test("replacing an empty branch with a symlink during Trash cancels deletion of the project", async (t) => {
  const { root, vault, temp, index } = fixture(t);
  const row = note();
  const prefs = { groups: ["Студия", branch, branch + "/Ещё"] };
  vault.save({ notes: [row], prefs });
  const raw = read(index);
  const parent = path.join(root, branch);
  const outside = path.join(temp, "outside");
  await assert.rejects(
    vault.remove({ target: { group: "Студия" }, ids: ["a"], prefs: {} }, async (item) => {
      fs.renameSync(item, path.join(temp, "trash"));
      fs.renameSync(parent, outside);
      fs.symlinkSync(outside, parent);
    }),
    /ссылкой/,
  );
  assert.equal(read(index), raw);
  assert.deepEqual(fs.readdirSync(path.join(outside, "Ещё")), []);
  assert.throws(() => createVault(root).load(), /ссылкой/);
  fs.unlinkSync(parent);
  fs.renameSync(outside, parent);
  assert.deepEqual(vault.load(), { notes: [row], prefs });
});

for (const action of ["patch", "remove"]) {
  test(`empty folder cleanup after ${action} rechecks the parent even when the leaf inode matches`, async (t) => {
    const { vault, root, index, temp } = fixture(t);
    const child = branch + "/Ещё";
    vault.save({ notes: [], prefs: { groups: ["Студия", branch, child] } });
    const outside = path.join(temp, "outside");
    const parent = path.join(root, branch);
    const rename = fs.renameSync;
    t.mock.method(console, "warn", () => {});
    t.mock.method(fs, "renameSync", (from, to) => {
      rename(from, to);
      if (to === index) {
        rename(parent, outside);
        fs.symlinkSync(outside, parent);
      }
    });
    const prefs = { groups: ["Студия"] };
    if (action === "patch") vault.patch({ notes: [], prefs });
    else await vault.remove({ target: { group: branch }, ids: [], prefs, permanent: true });
    assert.ok(fs.lstatSync(parent).isSymbolicLink());
    assert.deepEqual(fs.readdirSync(path.join(outside, "Ещё")), []);
    assert.deepEqual(createVault(root).load(), { notes: [], prefs });
  });
}

test("a case-only folder rename keeps filenames and empty descendants on either kind of volume", (t) => {
  const { root, vault, dir } = fixture(t);
  const initial = tree();
  vault.save(initial);
  const folder = "Студия/ПЛАН";
  const renamed = tree(folder);
  vault.patch(renamed);
  assert.deepEqual(fs.readdirSync(dir).sort(), ["ПЛАН", "План 2"]);
  assert.equal(read(path.join(root, folder, "Свет.md")), note().text);
  assert.deepEqual(fs.readdirSync(path.join(root, folder, "Пустая")), []);
  assert.deepEqual(createVault(root).load(), renamed);
});

test("failed old-file cleanup cannot revert a folder move after the index has committed", (t) => {
  const { root, vault, file } = fixture(t);
  vault.save(state(note()));
  const moved = { ...note(), group: "Дом/Студия" };
  const unlink = fs.unlinkSync;
  const warning = t.mock.method(console, "warn", () => {});
  t.mock.method(fs, "unlinkSync", (target) => {
    if (target === file) throw Object.assign(new Error("locked"), { code: "EBUSY" });
    unlink(target);
  });
  vault.patch({ notes: [moved] });
  assert.equal(warning.mock.callCount(), 1);
  const changed = { ...moved, text: moved.text + "!" };
  vault.patch({ notes: [changed] });
  assert.equal(read(file), moved.text);
  assert.deepEqual(createVault(root).load(), state(changed));
});
