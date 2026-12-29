#!/usr/bin/env node
import { _electron as electron } from "playwright-core";
import { executablePath } from "./bundle-path.mjs";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const packaged = process.argv.includes("--bundle");
const profile = await mkdtemp(path.join(await realpath(tmpdir()), "ordnnote-library-"));
const notes = path.join(profile, "Notes");
const first = "# Запись\nТекст первой заметки.";
const second = "# Вторая";
const original = path.join(notes, "Заметки", "Запись.md");
const moved = path.join(notes, "Тесты", "Запись.md");
const other = path.join(notes, "Тесты", "Вторая.md");
const errors = [];
let page;

async function session(run) {
  const app = await electron.launch({
    env: { ...process.env, ORDN_TEST_BACKGROUND: "1" },
    cwd: root,
    ...(packaged ? { executablePath } : {}),
    args: ["--user-data-dir=" + profile, ...(packaged ? [] : ["."])],
    timeout: 18000,
  });
  try {
    assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), profile);
    page = await app.firstWindow({ timeout: 15000 });
    page.setDefaultTimeout(4500);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await run(app);
  } finally {
    await app.close();
  }
  assert.deepEqual(errors, []);
}

const button = (name, scope = page) => scope.getByRole("button", { name, exact: true });
const row = (name) => page.locator(".project .note-row").filter({ hasText: name });
const restoreButton = (name) => button("Восстановить «" + name + "»", page.getByRole("dialog"));
const archive = () => button("Архив", page.locator(".sidebar"));
async function restore(name) {
  await restoreButton(name).click();
  await row(name).waitFor();
  if (await page.getByRole("dialog").isVisible()) await page.keyboard.press("Escape");
}
async function save() {
  await page.keyboard.press("ControlOrMeta+s");
  await page.locator(".saved").filter({ hasText: "Сохранено" }).waitFor();
}
async function write(text) {
  await page.locator(".cm-content .cm-placeholder").waitFor();
  await page.locator(".cm-content").focus();
  await page.keyboard.insertText(text);
  await save();
}
async function checkFiles() {
  assert.equal(await readFile(moved, "utf8"), first);
  assert.equal(await readFile(other, "utf8"), second);
  const files = await readdir(notes, { recursive: true });
  assert.deepEqual(
    files.filter((file) => file.endsWith(".md")).sort(),
    [moved, other].map((file) => path.relative(notes, file)).sort(),
  );
}
async function checkEmpty() {
  await page.locator(".cm-content").waitFor({ state: "detached" });
  assert.equal(await page.locator(".sidebar .note-row").count(), 0);
}
async function archiveSecond() {
  await row("Запись").click();
  assert.equal(await row("Запись").getAttribute("aria-current"), "page");
  assert.notEqual(await row("Вторая").getAttribute("aria-current"), "page");
  await row("Вторая").click({ button: "right" });
  await button("В архив").click();
  await row("Вторая").waitFor({ state: "detached" });
  assert.equal(await row("Запись").getAttribute("aria-current"), "page");
  await save();
}

async function renameTo(name) {
  await page.locator(".create input").fill(name);
  await page.keyboard.press("Enter");
  await save();
}

async function checkEditing(app) {
  await row("Запись").click({ button: "right" });
  await button("Переименовать…").click();
  await renameTo("План");
  assert.equal(await readFile(path.join(notes, "Тесты", "План.md"), "utf8"), first.replace("Запись", "План"));
  await page.keyboard.press("ControlOrMeta+z");
  await row("Запись").waitFor();
  await save();
  await checkFiles();
  await button("Действия с заметкой").click();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Дублировать");
  await page.keyboard.press("Enter");
  await row("Запись (копия)").waitFor();
  await save();
  const copy = first.replace("Запись", "Запись (копия)");
  assert.equal(await readFile(path.join(notes, "Тесты", "Запись (копия).md"), "utf8"), copy);
  await row("Запись (копия)").dragTo(button("Заметки", page.locator(".project")), { steps: 14 });
  await save();
  assert.equal(await readFile(path.join(notes, "Заметки", "Запись (копия).md"), "utf8"), copy);
  await button("Действия с папкой «Заметки»").click();
  await button("Переименовать папку…").click();
  await renameTo("Мои заметки");
  assert.equal(await readFile(path.join(notes, "Мои заметки", "Запись (копия).md"), "utf8"), copy);
  // The inactive title must replace the cached document on reopening.
  await row("Запись (копия)").click();
  await page.locator('.project .note-row[title="Запись"]').click({ button: "right" });
  await button("Переименовать…").click();
  await renameTo("Проект");
  await row("Проект").click();
  await page.locator(".cm-line").first().filter({ hasText: "Проект" }).waitFor();
  if (process.platform !== "darwin") return;
  const nativeKey = (keyCode) =>
    app.evaluate(({ BrowserWindow }, keyCode) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents;
      for (const type of ["keyDown", "keyUp"])
        contents.sendInputEvent({ type, keyCode, modifiers: ["meta"] });
    }, keyCode);
  await nativeKey("W");
  await page.getByRole("tab", { name: "Проект.md" }).waitFor({ state: "detached" });
  assert.equal(await page.getByRole("tab").count(), 1);
  await nativeKey("N");
  await page.locator(".cm-placeholder").waitFor();
  assert.equal(await page.getByRole("tab").count(), 2);
}

try {
  await session(async () => {
    await button("Создать заметку").waitFor();
    await button("Открыть примеры").waitFor();
    await checkEmpty();
    await button("Создать заметку").click();
    await write(first);
    assert.equal(await readFile(original, "utf8"), first);

    await button("Создать папку с заметкой").click();
    await page.locator(".create input").fill("Тесты");
    await page.keyboard.press("Enter");
    await write(second);
    assert.equal(await readFile(other, "utf8"), second);

    await row("Запись").click();
    await button("Действия с заметкой").click();
    await button("Переместить в папку…").click();
    await button("Тесты", page.getByRole("dialog")).click();
    await save();
    await assert.rejects(readFile(original), { code: "ENOENT" });
    await checkFiles();

    await archiveSecond();
    assert.equal(await page.locator(".sidebar .note-row").count(), 1);
    await page.keyboard.press("ControlOrMeta+k");
    const results = page.locator(".finder .results .option");
    await results.filter({ hasText: "Запись" }).waitFor();
    assert.equal(await results.filter({ hasText: "Вторая" }).count(), 0);
    await page.locator(".finder input").fill("Вторая");
    await results.first().waitFor({ state: "detached" });
    await page.keyboard.press("Escape");
  });

  await session(async () => {
    await row("Запись").waitFor();
    assert.equal(await row("Вторая").count(), 0);
    await checkFiles();
    await archive().click();
    await restore("Вторая");
    await save();
    await checkFiles();

    await archiveSecond();
    await button("Действия с заметкой").click();
    await button("В архив").click();
    await checkEmpty();
  });

  await session(async (app) => {
    await archive().waitFor();
    await checkEmpty();
    await checkFiles();
    await archive().click();
    await restoreButton("Вторая").waitFor();
    await restore("Запись");
    await row("Запись").click();
    assert.equal(await page.locator(".cm-content .cm-line").nth(1).textContent(), first.split("\n")[1]);
    await save();
    await checkFiles();
    await checkEditing(app);
  });
  console.log("Library, move, search, archive, restore, rename, undo, drag and native tabs passed.");
} finally {
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
