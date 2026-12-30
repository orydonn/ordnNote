import { _electron as electron } from "playwright-core";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtemp, rm, readFile, realpath, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createVault } from "../vault.cjs";
import { callAgent } from "../agent-socket.cjs";
import { defaults } from "../src/app/model.js";
import { bundle, executablePath } from "./bundle-path.mjs";

const profile = await mkdtemp(join(await realpath(tmpdir()), "ordn-agents-"));
const vaultDir = join(profile, "Notes");
const packaged = process.argv.includes("--bundle");
const file = join(vaultDir, "Студия", "План.md");
const initial = "# План\n\n- [ ] Выбрать свет\n\nЧерновик";
const errors = [];
const request = (tool, args = {}) => callAgent(profile, { tool, args });
const read = () => request("read_note", { id: "plan" });
let app, page;
const button = (name) => page.getByRole("button", { name, exact: true });
const panel = () => page.getByRole("dialog", { name: "Агенты" });
const status = () => panel().getByRole("status");
async function openSettings() {
  await button("Меню ordnNote").click();
  await button("Агенты").click();
  await panel().waitFor();
}
async function start() {
  app = await electron.launch({
    env: { ...process.env, ORDN_TEST_BACKGROUND: "1" },
    ...(packaged ? { executablePath } : {}),
    args: ["--user-data-dir=" + profile, ...(packaged ? [] : ["."])],
    timeout: 18000,
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), profile);
  page = await app.firstWindow();
  page.setDefaultTimeout(5000);
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.locator(".cm-content").waitFor();
}
const client = new Client({ name: "ordnNote-test", version: "1.0.0" });
async function invoke(name, args = {}) {
  const response = await client.callTool({ name, arguments: args });
  assert.ok(!response.isError, JSON.stringify(response.content));
  return response.structuredContent;
}
try {
  createVault(vaultDir).save({
    notes: [
      { id: "plan", text: initial, group: "Студия", updated: 1, star: false },
      { id: "private", text: "# Идея", group: "Личное", updated: 1, star: false },
    ],
    // Notebook data cannot enable access.
    prefs: {
      ...defaults,
      activeId: "plan",
      groups: ["Студия", "Личное"],
      tabs: ["plan"],
      agentAccess: "write",
    },
  });
  await start();
  await openSettings();
  await status().filter({ hasText: "Нет доступа" }).waitFor();
  await assert.rejects(read(), { code: "UNAVAILABLE" });
  const project = panel().getByRole("combobox");
  await project.selectOption("Студия");
  await button("Только чтение").click();
  await status().filter({ hasText: "Доступ открыт" }).waitFor();
  assert.equal((await request("status")).access, "read");
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        packaged ? join(bundle, "Contents/Resources/ordn.mjs") : join(import.meta.dirname, "ordn.mjs"),
        "mcp",
      ],
      env: { ...process.env, ORDN_PROFILE: profile },
    }),
  );
  const methods = (await client.listTools()).tools.map((t) => t.name);
  assert.equal(methods.length, 13);
  assert.deepEqual(
    (await invoke("list_notes")).items.map((n) => n.id),
    ["plan"],
  );
  assert.equal((await invoke("read_note", { id: "plan" })).text, initial);
  await assert.rejects(request("read_note", { id: "private" }), { code: "NOT_FOUND" });
  await assert.rejects(request("create_note", { project: "Студия", title: "Эскиз" }), { code: "FORBIDDEN" });
  await button("Чтение и правки").click();
  await panel().locator("button[aria-pressed=true]").filter({ hasText: "Чтение и правки" }).waitFor();
  await page.keyboard.press("Escape");
  const old = await read();
  await page.locator(".cm-content").click();
  await page.keyboard.press("Meta+ArrowDown");
  await page.keyboard.insertText(" автора");
  await assert.rejects(
    request("append_note", { id: "plan", revision: old.revision, text: "Устаревший текст" }),
    { code: "CONFLICT" },
  );
  await page.keyboard.press("Meta+Shift+ArrowLeft");
  assert.equal((await invoke("get_selection")).text, "Черновик автора");
  const live = await read();
  assert.equal(live.text, initial + " автора");
  const edit = { id: "plan", revision: live.revision, oldText: "Черновик", newText: "Текст" };
  const races = await Promise.allSettled([request("edit_note", edit), request("edit_note", edit)]);
  assert.equal(races.filter((v) => v.status === "fulfilled").length, 1);
  assert.equal(races.find((v) => v.status === "rejected").reason.code, "CONFLICT");
  await page.locator(".cm-line").filter({ hasText: "Текст автора" }).waitFor();
  assert.equal(await readFile(file, "utf8"), live.text.replace("Черновик", "Текст"));
  await page.keyboard.press("Meta+z");
  await page.locator(".cm-line").filter({ hasText: "Черновик автора" }).waitFor();
  assert.equal((await read()).text, live.text);
  const task = (await invoke("get_tasks", { status: "open" })).items[0];
  const checked = await invoke("set_task_status", {
    id: task.id,
    line: task.line,
    revision: task.revision,
    status: "done",
  });
  await page.locator('.md-check[aria-checked="true"]').waitFor();
  assert.equal((await read()).revision, checked.revision);
  const made = await invoke("create_note", { title: "Материалы", project: "Студия", text: "[[План]]" });
  assert.equal((await invoke("get_active_note")).id, "plan");
  assert.equal((await invoke("get_links", { id: "plan" })).incoming[0].id, made.id);
  await page.locator('.note-row[title="Материалы"]').waitFor();
  await invoke("append_note", { id: made.id, revision: made.revision, text: "Сосна" });
  assert.equal((await invoke("search_notes", { query: "Сосна" })).total, 1);
  await openSettings();
  await status().filter({ hasText: "Доступ открыт" }).waitFor();
  await page.screenshot({ path: ".out/agent-panel.png", scale: "css" });
  await button("Отменить правку «Материалы»").click();
  assert.equal((await invoke("search_notes", { query: "Сосна" })).total, 0);
  await app.close();
  await start();
  await openSettings();
  await status().filter({ hasText: "Доступ открыт" }).waitFor();
  assert.equal(await panel().getByRole("combobox").inputValue(), "Студия");
  const saved = await read();
  assert.equal(saved.text, live.text.replace("[ ]", "[x]"));
  assert.notEqual(saved.revision, checked.revision);
  await writeFile(file, "# План\n\nВнешнее изменение");
  await assert.rejects(request("append_note", { id: "plan", revision: saved.revision, text: "Конфликт" }), {
    code: "SAVE_FAILED",
  });
  assert.equal((await read()).text, saved.text);
  assert.equal(await readFile(file, "utf8"), "# План\n\nВнешнее изменение");
  await button("Выключен").click();
  await status().filter({ hasText: "Нет доступа" }).waitFor();
  await assert.rejects(read(), { code: "UNAVAILABLE" });
  assert.deepEqual(errors, []);
  console.log(
    "Agent permissions, MCP, selection, concurrent edits, undo, task sync, project isolation, restart and external conflict passed.",
  );
} catch (e) {
  console.log(errors);
  if (page && !page.isClosed()) {
    console.log((await page.locator("body").innerText()).slice(-900));
    await page.screenshot({ path: ".out/agent-fail.png", scale: "css" });
  }
  throw e;
} finally {
  await client.close().catch(() => {});
  await app?.close().catch(() => {});
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
