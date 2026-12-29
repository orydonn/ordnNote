#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";
import { executablePath } from "./bundle-path.mjs";
import { defaults } from "../src/app/model.js";
import { scene } from "../src/app/documents.js";
import { createVault } from "../vault.cjs";

const packaged = process.argv.includes("--bundle");
const profile = await mkdtemp(path.join(await realpath(tmpdir()), "ordnnote-removal-"));
const notes = path.join(profile, "Notes");
const trash = path.join(profile, "fake-trash");
const read = (...parts) => readFile(path.join(...parts), "utf8");
const index = async () => JSON.parse(await read(notes, ".ordnnote.json"));
const list = async (...parts) => (await readdir(path.join(...parts))).sort();
const errors = [];
let page;

const doc = (id, text, group = "Заметки") => ({ id, text, group, star: false, updated: Date.now() });
const sketch = { ...doc("sketch", "# Эскиз"), star: true, kind: "canvas", drawing: scene() };
const current = doc("current", "# Открытая\nТекст в редакторе.");
const keep = doc("keep", "# Итог\nСохранить эту строку.");
const archived = doc("old", "# Архивная\nСтарый текст.", "Макет");
const board = { ...doc("board", "# Задачи\n- [ ] Сверить размеры", "Макет"), kind: "kanban" };
const canvas = { ...doc("canvas", "# Схема", "Макет"), kind: "canvas", drawing: scene() };
const library = {
  notes: [sketch, current, keep, archived, board, canvas],
  prefs: {
    ...defaults,
    groups: ["Заметки", "Макет"],
    tabs: ["sketch", "current", "keep", "board", "canvas"],
    activeId: "current",
    archived: ["old"],
    kanbans: { board: { view: "table" } },
    graph: { centerId: "board", pins: [{ id: "canvas", x: 10, y: 20 }] },
  },
};

// Runs in the Electron main process. Only accept staged items inside this test profile.
function installFakeTrash({ shell }, { notes, trash }) {
  const fs = process.getBuiltinModule("fs");
  const path = process.getBuiltinModule("path");
  const fake = async (filename) => {
    const stage = path.dirname(filename);
    const name = path.basename(filename);
    if (
      path.dirname(stage) !== notes ||
      !/^\.trash-[\w-]+$/.test(path.basename(stage)) ||
      fs.realpathSync(filename) !== filename ||
      fs.realpathSync(trash) !== trash
    ) {
      throw new Error("Unexpected trash path: " + filename);
    }
    fake.calls.push(name);
    if (fake.rejectNext) {
      fake.rejectNext = false;
      throw new Error("Simulated trash failure");
    }
    const destination = path.join(trash, name);
    if (fs.existsSync(destination)) throw new Error("Duplicate trash item: " + name);
    fs.renameSync(filename, destination);
  };
  fake.calls = [];
  Object.defineProperty(shell, "trashItem", { value: fake, writable: false, configurable: false });
  return shell.trashItem === fake;
}

const calls = (app) => app.evaluate(({ shell }) => shell.trashItem.calls);
async function session(run) {
  const app = await electron.launch({
    cwd: path.resolve(import.meta.dirname, ".."),
    env: { ...process.env, ORDN_TEST_BACKGROUND: "1" },
    ...(packaged ? { executablePath } : {}),
    args: ["--user-data-dir=" + profile, ...(packaged ? [] : ["."])],
    timeout: 18000,
  });
  try {
    assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), profile);
    assert.ok(await app.evaluate(installFakeTrash, { notes, trash }), "Could not replace shell.trashItem");
    assert.deepEqual(await calls(app), []);
    page = await app.firstWindow({ timeout: 15000 });
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await run(app);
    assert.equal(await page.locator(".save-error").count(), 0);
  } finally {
    await app.close();
  }
  assert.deepEqual(errors, []);
}

const button = (name, scope = page) => scope.getByRole("button", { name, exact: true });
const row = (name, scope = ".project") => page.locator(`${scope} .note-row[title="${name}"]`);
const folder = (name) => button(`Действия с папкой «${name}»`, page.locator(".project"));
const alert = () => page.getByRole("alertdialog");
async function appendText(text) {
  const editor = page.locator(".cm-content");
  await editor.press(process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End");
  await page.keyboard.insertText(text);
  await editor.locator(".cm-line").filter({ hasText: text.trim() }).waitFor();
}
async function askFile(name, scope = ".project") {
  await row(name, scope).hover();
  await button(`Действия с файлом «${name}»`, page.locator(scope)).click({ button: "left" });
  await button("Удалить файл…", page.locator(".context")).click();
  await alert().getByText(name, { exact: true }).waitFor();
}
async function askProject(name) {
  await folder(name).click({ button: "left" });
  await button("Удалить проект…", page.locator(".context")).click();
  await alert().getByText(name, { exact: true }).waitFor();
}
async function confirm() {
  await button("Удалить", alert()).click();
  await alert().waitFor({ state: "detached" });
}
async function checkActive(name, tabs) {
  await page.locator(`.project .note-row[title="${name}"][aria-current="page"]`).waitFor();
  assert.equal(await page.locator(".tabs [role=tab]").count(), tabs.length);
  assert.equal(await page.locator('.tabs [aria-selected="true"]').getAttribute("title"), name + ".md");
  const { prefs, notes: entries } = await index();
  assert.deepEqual(prefs.tabs, tabs);
  assert.equal(entries.find((n) => n.id === prefs.activeId)?.file, name + ".md");
}
async function checkUnchanged(app, attempts) {
  assert.deepEqual(await calls(app), attempts);
  assert.deepEqual(await list(trash), []);
  assert.deepEqual(await list(notes), [".ordnnote.json", "Заметки", "Макет"]);
  assert.deepEqual(createVault(notes).load(), library);
  await checkActive("Открытая", library.prefs.tabs);
  await row("Эскиз", ".pinned").waitFor();
}
async function checkSurvivor() {
  await checkActive("Итог", ["keep"]);
  assert.equal(await page.locator(".sidebar .note-row").count(), 1);
  assert.equal(await page.locator(".pinned, .sidebar .archive").count(), 0);
  assert.equal(await folder("Макет").count(), 0);
  const data = await index();
  assert.deepEqual(
    data.notes.map((n) => n.id),
    ["keep"],
  );
  assert.equal(data.prefs.activeId, "keep");
  assert.deepEqual(data.prefs.groups, ["Заметки"]);
  assert.deepEqual(data.prefs.folded, []);
  assert.deepEqual(data.prefs.archived, []);
  assert.deepEqual(data.prefs.kanbans, {});
  assert.deepEqual(data.prefs.graph, { pins: [] });
  assert.deepEqual(await list(notes), [".ordnnote.json", "Заметки"]);
  assert.deepEqual(await list(notes, "Заметки"), ["Итог.md"]);
  assert.equal(await read(notes, "Заметки", "Итог.md"), keep.text);
}
async function checkEmpty(groups) {
  await button("Открыть примеры").waitFor();
  assert.equal(await page.locator(".sidebar .note-row, .cm-content, [role=tab]").count(), 0);
  assert.equal(await page.locator(".project").count(), groups.length);
  const { notes: entries, prefs } = await index();
  assert.deepEqual(entries, []);
  assert.deepEqual(prefs.groups, groups);
  assert.deepEqual(prefs.tabs, []);
  assert.equal(prefs.activeId, null);
  assert.deepEqual(await list(notes), [".ordnnote.json", ...groups]);
}

try {
  await mkdir(trash);
  createVault(notes).save(library);
  await session(async (app) => {
    await askFile("Эскиз");
    await button("Отмена", alert()).click();
    await alert().waitFor({ state: "detached" });
    await checkUnchanged(app, []);
    await askFile("Эскиз", ".pinned");
    await page.keyboard.press("Escape");
    await alert().waitFor({ state: "detached" });
    await checkUnchanged(app, []);
    await askProject("Макет");
    assert.match(await alert().innerText(), /3 файла, из них 1 в архиве/i);
    await button("Отмена", alert()).click();
    await alert().waitFor({ state: "detached" });
    await checkUnchanged(app, []);

    await app.evaluate(({ shell }) => {
      shell.trashItem.rejectNext = true;
    });
    await askFile("Эскиз", ".pinned");
    await button("Удалить", alert()).click();
    await alert()
      .getByRole("alert")
      .filter({ hasText: /корзин/i })
      .waitFor();
    await checkUnchanged(app, ["Эскиз.excalidraw"]);
    await confirm();
    await row("Эскиз").waitFor({ state: "detached" });
    assert.equal(await row("Эскиз", ".pinned").count(), 0);
    await checkActive("Открытая", ["current", "keep", "board", "canvas"]);
    assert.equal(await read(trash, "Эскиз.excalidraw"), sketch.drawing);

    const extra = " Последняя правка.";
    await appendText(extra);
    await askFile("Открытая");
    await confirm();
    await checkActive("Итог", ["keep", "board", "canvas"]);
    assert.equal(await row("Открытая").count(), 0);
    assert.equal(await read(trash, "Открытая.md"), current.text + extra);
    assert.deepEqual(await list(notes, "Заметки"), ["Итог.md"]);

    await button("Архив", page.locator(".sidebar")).click();
    await button("Восстановить «Архивная»").waitFor();
    await page.keyboard.press("Escape");
    await row("Задачи").click();
    await page.locator(".task-row").filter({ hasText: "Сверить размеры" }).waitFor();
    await button("Макет", page.locator(".project")).click();
    await askProject("Макет");
    await confirm();
    await checkSurvivor();
    assert.deepEqual(await calls(app), ["Эскиз.excalidraw", "Эскиз.excalidraw", "Открытая.md", "Макет"]);
    assert.deepEqual(await list(trash, "Макет"), ["Архивная.md", "Задачи.md", "Схема.excalidraw"]);
    assert.equal(await read(trash, "Макет", "Архивная.md"), archived.text);
    assert.equal(await read(trash, "Макет", "Задачи.md"), board.text);
    assert.equal(await read(trash, "Макет", "Схема.excalidraw"), canvas.drawing);
  });

  await session(async (app) => {
    await checkSurvivor();
    const extra = " После перезапуска.";
    await appendText(extra);
    await page.keyboard.press("ControlOrMeta+s");
    await page.locator(".saved").filter({ hasText: "Сохранено" }).waitFor();
    assert.equal(await read(notes, "Заметки", "Итог.md"), keep.text + extra);

    await askFile("Итог");
    await confirm();
    await checkEmpty(["Заметки"]);
    assert.equal(await read(trash, "Итог.md"), keep.text + extra);
    await askProject("Заметки");
    await confirm();
    await checkEmpty([]);
    assert.deepEqual(await calls(app), ["Итог.md", "Заметки"]);
    assert.deepEqual(await list(trash, "Заметки"), []);
  });
  await session(async () => checkEmpty([]));
  // The permanent option must apply to the current confirmation only.
  const second = createVault(notes);
  second.load();
  second.save(library);
  await session(async (app) => {
    const permanent = () => alert().getByRole("checkbox", { name: "Удалить безвозвратно" });
    async function erase() {
      await permanent().check();
      await button("Удалить навсегда", alert()).click();
      await alert().waitFor({ state: "detached" });
    }
    await askFile("Итог");
    await permanent().check();
    await button("Отмена", alert()).click();
    assert.equal(await read(notes, "Заметки", "Итог.md"), keep.text);
    await askFile("Открытая");
    assert.equal(await permanent().isChecked(), false);
    await erase();
    await checkActive("Итог", ["sketch", "keep", "board", "canvas"]);
    await assert.rejects(read(notes, "Заметки", "Открытая.md"), { code: "ENOENT" });
    await button("Архив", page.locator(".sidebar")).click();
    await button("Удалить файл «Архивная»").click();
    await erase();
    await assert.rejects(read(notes, "Макет", "Архивная.md"), { code: "ENOENT" });
    await askProject("Макет");
    assert.equal(await permanent().isChecked(), false);
    assert.ok((await alert().innerText()).includes("2 файла"));
    await erase();
    await askFile("Эскиз", ".pinned");
    await erase();
    await checkSurvivor();
    assert.deepEqual(await calls(app), []);
  });
  await session(async () => checkSurvivor());
  console.log(
    "File and project removal, permanent deletion, cancel, retry, pinned items, archive, tabs and restart passed.",
  );
} finally {
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
