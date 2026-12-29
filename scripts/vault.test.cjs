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

test("prefs and single-note patches skip unrelated Markdown", (t) => {
  const { root, vault, file, index } = fixture(t);
  const a = note(),
    b = note("b", "# Смета");
  vault.save(state(a, b));
  const ino = fs.statSync(file).ino;
  const open = t.mock.method(fs, "openSync");
  vault.patch({ notes: [], prefs: { activeId: "b" } });
  vault.patch({ notes: [{ ...b, text: "# Смета\nправки" }] });
  const opened = open.mock.calls.map((call) => call.arguments[0]);
  assert.ok(opened.includes(index));
  assert.ok(!opened.includes(file));
  assert.equal(fs.statSync(file).ino, ino);
  t.mock.restoreAll();
  assert.deepEqual(createVault(root).load(), {
    notes: [a, { ...b, text: "# Смета\nправки" }],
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
