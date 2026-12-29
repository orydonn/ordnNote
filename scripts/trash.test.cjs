const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { createVault } = require("../vault.cjs");

const read = (file) => fs.readFileSync(file, "utf8");
const note = {
  id: "a",
  group: "Студия",
  text: "# Свет\r\n\r\nЛампа  \r\n",
  star: true,
  updated: 1700000000000,
};
const other = { ...note, id: "b", group: "Дом", text: "# Свет\nТоршер" };
const board = { ...note, id: "k", kind: "kanban", text: "# План\n- [ ] Кабель <!-- ordn:doing -->" };
const canvas = {
  ...note,
  id: "c",
  kind: "canvas",
  text: "# Схема\n[[Свет]]",
  drawing: JSON.stringify({ type: "excalidraw", version: 2, elements: [], files: {}, appState: {} }) + "\n",
};

function fixture(t, documents = [note]) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ordnnote-trash-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = path.join(temp, "notes");
  const dir = path.join(root, note.group);
  const trash = [];
  const trashItem = t.mock.fn(async (itemPath) => {
    assert.ok(fs.realpathSync(itemPath).startsWith(fs.realpathSync(temp) + path.sep));
    const destination = path.join(fs.mkdtempSync(path.join(temp, "trash-")), path.basename(itemPath));
    fs.renameSync(itemPath, destination);
    trash.push(destination);
  });
  const vault = createVault(root);
  const groups = [note.group, other.group];
  const initial = {
    notes: [...documents, other],
    prefs: { groups, activeId: "a", tabs: ["a", "b"], archived: documents.includes(canvas) ? ["c"] : [] },
  };
  vault.save(initial);
  const prefs = { groups: [other.group], activeId: "b", tabs: ["b"], archived: [] };
  return {
    temp,
    root,
    vault,
    dir,
    trash,
    trashItem,
    initial,
    file: path.join(dir, "Свет.md"),
    index: path.join(root, ".ordnnote.json"),
    single: {
      target: { id: "a" },
      ids: ["a"],
      prefs: { ...prefs, groups, archived: initial.prefs.archived },
    },
    project: { target: { group: note.group }, ids: documents.map((n) => n.id).reverse(), prefs },
  };
}

test("removing the last note keeps its empty project and leaves unrelated external edits alone", async (t) => {
  const { root, vault, dir, file, single, trash, trashItem } = fixture(t);
  const edited = { ...other, text: "# Свет\nИзменено в редакторе" };
  fs.writeFileSync(path.join(root, other.group, "Свет.md"), edited.text);
  await vault.remove(single, trashItem);
  assert.equal(fs.existsSync(file), false);
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.equal(trash.length, 1);
  assert.equal(path.basename(trash[0]), "Свет.md");
  assert.equal(read(trash[0]), note.text);
  assert.deepEqual(createVault(root).load(), { notes: [edited], prefs: single.prefs });
});

test("the empty project left after removing a note can itself be removed with no IDs", async (t) => {
  const { root, vault, dir, single, project, trashItem } = fixture(t);
  await vault.remove(single, trashItem);
  await vault.remove({ ...project, ids: [] }, trashItem);
  assert.equal(fs.existsSync(dir), false);
  assert.deepEqual(createVault(root).load(), { notes: [other], prefs: project.prefs });
});

test("project removal accepts unordered IDs and trashes Markdown, kanban and archived drawings together", async (t) => {
  const { root, vault, dir, project, trash, trashItem } = fixture(t, [note, board, canvas]);
  await vault.remove(project, trashItem);
  assert.equal(fs.existsSync(dir), false);
  assert.equal(trash.length, 1);
  const [folder] = trash;
  assert.equal(path.basename(folder), note.group);
  assert.deepEqual(fs.readdirSync(folder).sort(), ["План.md", "Свет.md", "Схема.excalidraw"]);
  assert.equal(read(path.join(folder, "Свет.md")), note.text);
  assert.equal(read(path.join(folder, "План.md")), board.text);
  assert.equal(read(path.join(folder, "Схема.excalidraw")), canvas.drawing);
  assert.deepEqual(createVault(root).load(), { notes: [other], prefs: project.prefs });
  vault.patch({ notes: [], order: ["b"] });
});

test("project removal leaves unindexed files and subdirectories in place", async (t) => {
  const { root, vault, dir, project, trash, trashItem } = fixture(t);
  const nested = path.join(dir, "Вложения");
  fs.mkdirSync(nested);
  fs.writeFileSync(path.join(nested, "Свет.md"), "nested");
  fs.writeFileSync(path.join(dir, "Черновик.md"), "external");
  await vault.remove(project, trashItem);
  assert.deepEqual(fs.readdirSync(dir).sort(), ["Вложения", "Черновик.md"]);
  assert.equal(read(path.join(nested, "Свет.md")), "nested");
  assert.equal(read(path.join(dir, "Черновик.md")), "external");
  assert.equal(trash.length, 1);
  assert.equal(path.basename(trash[0]), note.group);
  assert.deepEqual(fs.readdirSync(trash[0]), ["Свет.md"]);
  assert.equal(read(path.join(trash[0], "Свет.md")), note.text);
  assert.deepEqual(createVault(root).load(), { notes: [other], prefs: project.prefs });
});

test("a rejected trash operation leaves the original files, index and preferences available for retry", async (t) => {
  const { root, vault, index, initial, project, trashItem } = fixture(t, [note, canvas]);
  const raw = read(index);
  const refuse = t.mock.fn(async () => {
    throw new Error("Trash unavailable");
  });
  await assert.rejects(() => vault.remove(project, refuse));
  assert.equal(refuse.mock.callCount(), 1);
  assert.equal(read(index), raw);
  assert.deepEqual(createVault(root).load(), initial);
  await vault.remove(project, trashItem);
  assert.deepEqual(createVault(root).load(), { notes: [other], prefs: project.prefs });
});

test("only an exact target and the complete, unique set of confirmed IDs can reach trash", async (t) => {
  const { root, vault, initial, project, single, trashItem } = fixture(t, [note, canvas]);
  for (const request of [
    { ...single, target: {} },
    { ...single, target: { id: "a", group: note.group } },
    { ...single, target: { id: "a", extra: true } },
    { ...single, target: { id: "missing" }, ids: ["missing"] },
    { ...single, ids: ["b"] },
    { ...single, ids: ["a", "a"] },
    { ...single, ids: ["a", "b"] },
    { ...single, ids: "a" },
    { ...project, target: { group: note.group, extra: true } },
    { ...project, ids: ["a"] },
    { ...project, ids: ["a", "b"] },
    { ...project, ids: ["a", "c", "b"] },
    { ...project, ids: ["a", "c", "c"] },
    { ...project, prefs: null },
  ]) {
    await assert.rejects(() => vault.remove(request, trashItem), JSON.stringify(request));
  }
  assert.equal(trashItem.mock.callCount(), 0);
  assert.deepEqual(createVault(root).load(), initial);
});

for (const kind of ["file", "directory"]) {
  test(`removal rejects a symlink substituted for the ${kind} after save`, async (t) => {
    const { vault, temp, dir, file, index, project, trashItem } = fixture(t);
    const raw = read(index);
    const original = kind === "file" ? file : dir;
    const outside = path.join(temp, "outside");
    fs.renameSync(original, outside);
    fs.symlinkSync(outside, original);
    await assert.rejects(() => vault.remove(project, trashItem));
    assert.equal(trashItem.mock.callCount(), 0);
    assert.ok(fs.lstatSync(original).isSymbolicLink());
    assert.equal(read(kind === "file" ? outside : path.join(outside, "Свет.md")), note.text);
    assert.equal(read(index), raw);
  });
}

test("an external edit to an archived drawing prevents trashing the whole project", async (t) => {
  const { root, vault, dir, initial, project, trashItem } = fixture(t, [note, canvas]);
  const edited = { ...canvas, drawing: canvas.drawing + "\n" };
  fs.writeFileSync(path.join(dir, "Схема.excalidraw"), edited.drawing);
  await assert.rejects(() => vault.remove(project, trashItem));
  assert.equal(trashItem.mock.callCount(), 0);
  assert.deepEqual(createVault(root).load(), { ...initial, notes: [note, edited, other] });
});

test("an external edit while awaiting trash survives and cancels the index change", async (t) => {
  const { root, vault, file, initial, single, trashItem } = fixture(t);
  const edited = { ...note, text: "# Свет\nВнешние правки" };
  await assert.rejects(() =>
    vault.remove(single, async (itemPath) => {
      await trashItem(itemPath);
      fs.writeFileSync(file, edited.text);
    }),
  );
  assert.deepEqual(createVault(root).load(), { ...initial, notes: [edited, other] });
});

test("a second window's index update during trash is preserved alongside the originals", async (t) => {
  const { root, vault, initial, project, trashItem } = fixture(t, [note, canvas]);
  const second = createVault(root);
  second.load();
  const prefs = { ...initial.prefs, size: 18 };
  await assert.rejects(() =>
    vault.remove(project, async (itemPath) => {
      await trashItem(itemPath);
      second.patch({ notes: [], prefs });
    }),
  );
  assert.deepEqual(createVault(root).load(), { notes: initial.notes, prefs });
});

test("ordinary save and patch cannot implicitly remove an existing document", (t) => {
  const { root, vault, initial, project } = fixture(t);
  const edit = { ...other, text: "# Новое имя" };
  assert.throws(() => vault.save({ notes: [edit], prefs: project.prefs }));
  assert.throws(() => vault.patch({ notes: [edit], order: ["b"], prefs: project.prefs }));
  assert.deepEqual(createVault(root).load(), initial);
});

test("failed index publication preserves the original project and allows another attempt", async (t) => {
  const { root, vault, index, initial, project, trashItem } = fixture(t, [note, canvas]);
  const raw = read(index);
  const rename = fs.renameSync;
  let blocked = false;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (to === index) {
      blocked = true;
      throw new Error("Cannot publish");
    }
    rename(from, to);
  });
  await assert.rejects(() => vault.remove(project, trashItem));
  assert.ok(blocked);
  t.mock.restoreAll();
  assert.equal(read(index), raw);
  assert.deepEqual(createVault(root).load(), initial);
  await vault.remove(project, trashItem);
  assert.deepEqual(createVault(root).load(), { notes: [other], prefs: project.prefs });
});

test("permanent removal bypasses trash only when requested, and leaves no project copies or staging data", async (t) => {
  const { root, dir, vault, single, project, trashItem, file, initial } = fixture(t, [note, board, canvas]);
  await assert.rejects(vault.remove({ ...single, permanent: "false" }, trashItem));
  assert.deepEqual(createVault(root).load(), initial);
  await vault.remove({ ...single, permanent: true }, trashItem);
  assert.equal(fs.existsSync(file), false);
  assert.deepEqual(fs.readdirSync(dir).sort(), ["План.md", "Схема.excalidraw"]);
  await vault.remove({ ...project, ids: [board.id, canvas.id], permanent: true }, trashItem);
  assert.equal(trashItem.mock.callCount(), 0);
  assert.deepEqual(fs.readdirSync(root).sort(), [".ordnnote.json", "Дом"]);
  assert.deepEqual(createVault(root).load(), { notes: [other], prefs: project.prefs });
});

test("permanent project removal rolls back every original when one cannot be moved", async (t) => {
  const { root, vault, project, trashItem, initial, dir } = fixture(t, [note, board, canvas]);
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (from === path.join(dir, "Схема.excalidraw")) throw new Error("locked");
    rename(from, to);
  });
  await assert.rejects(vault.remove({ ...project, permanent: true }, trashItem), /locked/);
  assert.equal(trashItem.mock.callCount(), 0);
  assert.deepEqual(createVault(root).load(), initial);
});

test("permanent project removal skips external files and rejects changed documents", async (t) => {
  const { root, dir, file, vault, project, trashItem } = fixture(t);
  const external = path.join(dir, "Личный файл.md");
  fs.writeFileSync(external, "untracked");
  fs.writeFileSync(file, "changed");
  await assert.rejects(vault.remove({ ...project, permanent: true }, trashItem));
  assert.equal(read(file), "changed");
  fs.writeFileSync(file, note.text);
  await vault.remove({ ...project, permanent: true }, trashItem);
  assert.equal(read(external), "untracked");
  assert.deepEqual(fs.readdirSync(dir), ["Личный файл.md"]);
  assert.equal(trashItem.mock.callCount(), 0);
  assert.deepEqual(createVault(root).load(), { notes: [other], prefs: project.prefs });
});
