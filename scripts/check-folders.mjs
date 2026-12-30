import { _electron as electron } from "playwright-core";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtemp, rm, readFile, readdir, realpath } from "node:fs/promises";
import assert from "node:assert/strict";
import { createVault } from "../vault.cjs";
import { callAgent } from "../agent-socket.cjs";
import { writeAccess } from "../agent-bridge.cjs";
import { defaults } from "../src/app/model.js";
import { executablePath } from "./bundle-path.mjs";

const profile = await mkdtemp(join(await realpath(tmpdir()), "ordn-folders-"));
const root = join(profile, "Notes");
const packaged = process.argv.includes("--bundle");
const request = (tool, args = {}) => callAgent(profile, { tool, args });
const doc = (id, text, group = "Студия") => ({ id, text, group, star: false, updated: 1 });
const errors = [];
const text = "# Свет\n\n- [ ] Выбрать лампу\n\n[[Замеры]]";
const file = async (group, name) => readFile(join(root, group, name + ".md"), "utf8");
const index = async () => JSON.parse(await readFile(join(root, ".ordnnote.json"), "utf8"));
let app, page;
const button = (name, scope = page) => scope.getByRole("button", { name, exact: true });
const folder = (path) => page.locator('.group-title > button[title="' + path + '"]:first-child');
const note = (name) => page.locator('.project .note-row[title="' + name + '"]');
const plus = (path) => button("Создать в папке «" + path + "»").click();
const menu = (path) => button("Действия с папкой «" + path + "»").click();
const close = () => page.keyboard.press("Escape");
async function start() {
  app = await electron.launch({
    env: { ...process.env, ORDN_TEST_BACKGROUND: "1" },
    ...(packaged ? { executablePath } : {}),
    args: ["--user-data-dir=" + profile, ...(packaged ? [] : ["."])],
    timeout: 18000,
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), profile);
  page = await app.firstWindow();
  page.setDefaultTimeout(4500);
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await folder("Студия").waitFor();
}
async function nameFolder(name) {
  const field = page.locator(".create input");
  await field.fill(name);
  await field.press("Enter");
  await field.waitFor({ state: "detached" });
}
async function createFolder(parent, name) {
  await plus(parent);
  await button("Подпапка").click();
  await nameFolder(name);
  await folder(parent + "/" + name).waitFor();
}

try {
  createVault(root).save({
    notes: [
      doc("home", "# Замеры\n\n[[Свет]]"),
      doc("light", text),
      doc("other", "# Другой проект\n- [ ] Личная задача", "Студия 2"),
    ],
    prefs: { ...defaults, activeId: "home", groups: ["Студия", "Студия 2"], tabs: ["home"] },
  });
  writeAccess(profile, { access: "write", project: "Студия" });
  await start();
  await createFolder("Студия", "Ремонт");
  await createFolder("Студия/Ремонт", "Комнаты");
  await createFolder("Студия/Ремонт", "Эскизы");
  const path = "Студия/Ремонт/Комнаты";
  assert.deepEqual(await readdir(join(root, path)), []);
  await plus("Студия/Ремонт");
  await button("Подпапка").click();
  for (const name of ["комнаты", "../выход", "Раздел/Путь", ".папка"]) {
    await page.locator(".create input").fill(name);
    assert.ok(await page.locator(".create button.primary").isDisabled());
  }
  await close();
  await note("Свет").dragTo(folder(path), { steps: 16 });
  await note("Свет").click();
  assert.equal(await file(path, "Свет"), text);
  assert.deepEqual(await page.locator(".crumb .path").allTextContents(), ["Студия", "Ремонт", "Комнаты"]);
  assert.deepEqual(
    (await request("get_links", { id: "home" })).outgoing.map((n) => n.id),
    ["light"],
  );
  await page.locator(".crumb .path").first().click();
  assert.equal(await page.locator(".finder .results .option").count(), 2);
  await close();
  const made = await request("create_note", {
    project: path + "/Мебель/Кухня",
    title: "Стол",
    text: "- [ ] Заказать стол",
  });
  await note("Стол").waitFor();
  assert.equal((await request("list_notes", { project: "Студия/Ремонт" })).total, 2);
  assert.equal((await request("get_tasks")).total, 2);
  await assert.rejects(request("create_note", { project: "Студия 2/Идеи", title: "Тест" }), {
    code: "FORBIDDEN",
  });
  await page.screenshot({ path: ".out/folders.png", scale: "css" });
  await plus("Студия");
  await page.locator('[data-create="project-tasks"]').click();
  const tasks = page.locator(".project-task");
  await tasks.filter({ hasText: "Заказать стол" }).waitFor();
  assert.equal(await tasks.count(), 2);
  await folder("Студия/Ремонт").click();
  assert.equal(await note("Стол").count(), 0);
  await tasks.filter({ hasText: "Заказать стол" }).locator(".project-task-text").click();
  await note("Стол").waitFor();
  assert.equal((await request("get_active_note")).id, made.id);
  await folder("Студия/Ремонт").dragTo(folder(path), { steps: 12 });
  await folder(path).waitFor();
  await menu("Студия/Ремонт");
  await button("Переименовать папку…").click();
  await nameFolder("Проект");
  const changed = "Студия/Проект/Комнаты";
  await folder(changed).waitFor();
  assert.equal(await file(changed, "Свет"), text);
  await folder("Студия/Проект").dragTo(folder("Студия 2"), { steps: 16 });
  await folder("Студия 2/Проект/Комнаты").waitFor();
  await assert.rejects(request("read_note", { id: made.id }), { code: "NOT_FOUND" });
  assert.equal((await request("get_tasks")).total, 0);
  await menu("Студия 2/Проект");
  await button("Переместить папку…").click();
  const dialog = page.getByRole("dialog");
  assert.equal(await button("Студия 2/Проект/Комнаты", dialog).count(), 0);
  await button("Студия", dialog).click();
  await folder(changed).waitFor();
  assert.equal((await request("read_note", { id: made.id })).project, changed + "/Мебель/Кухня");
  await folder("Студия/Проект/Эскизы").dragTo(page.locator(".project-root"), { steps: 18 });
  await folder("Эскизы").waitFor();
  await folder(changed).click();
  await page.keyboard.press("Meta+s");
  assert.ok((await index()).prefs.folded.includes(changed));
  await app.close();
  await start();
  assert.equal(await folder(changed).getAttribute("aria-expanded"), "false");
  assert.equal(await note("Стол").count(), 0);
  await folder(changed).click();
  await note("Стол").waitFor();
  assert.deepEqual(await readdir(join(root, "Эскизы")), []);
  await menu(changed);
  await button("Удалить папку…").click();
  const confirmation = page.getByRole("alertdialog");
  assert.match(await confirmation.innerText(), /2 файла/);
  await confirmation.getByRole("checkbox").check();
  await button("Удалить навсегда", confirmation).click();
  await confirmation.waitFor({ state: "detached" });
  await assert.rejects(readdir(join(root, changed)), { code: "ENOENT" });
  assert.deepEqual(await readdir(join(root, "Студия/Проект")), []);
  assert.equal(await file("Студия", "Замеры"), "# Замеры\n\n[[Свет]]");
  assert.equal(await page.locator(".save-error").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Nested folders, drag and drop, rename, path filters, task rollups, MCP scope, folding, restart and subtree deletion passed.",
  );
} catch (e) {
  console.log(errors);
  if (page && !page.isClosed()) {
    console.log((await page.locator("body").innerText()).slice(-800));
    await page.screenshot({ path: ".out/folders-fail.png", scale: "css" });
  }
  throw e;
} finally {
  await app?.close().catch(() => {});
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
