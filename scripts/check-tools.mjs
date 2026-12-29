import { _electron as electron } from "playwright-core";
import { executablePath } from "./bundle-path.mjs";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import assert from "node:assert/strict";
const profile = await mkdtemp(join(await realpath(tmpdir()), "ordn-tools-"));
const packaged = process.argv.includes("--bundle");
const errors = [];
let app, page;
async function launch(dir = profile) {
  app = await electron.launch({
    env: { ...process.env, ORDN_TEST_BACKGROUND: "1" },
    ...(packaged ? { executablePath } : {}),
    args: ["--user-data-dir=" + dir, ...(packaged ? [] : ["."])],
    timeout: 18000,
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), dir);
  page = await app.firstWindow();
  page.setDefaultTimeout(4800);
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
}
const find = (selector) => page.locator(selector);
const button = (name) => page.getByRole("button", { name, exact: true });
const tool = (id) => find("[data-tool=" + id + "]").click();
const key = (k) => page.keyboard.press(k);
const type = (str) => page.keyboard.insertText(str);
const note = (name) => readFile(join(profile, "Notes", "Студия", name + ".md"), "utf8");
const index = async () => JSON.parse(await readFile(join(profile, "Notes", ".ordnnote.json"), "utf8"));
const settled = () =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
async function shot(name) {
  await settled();
  const image = await page.screenshot({ animations: "disabled" });
  await sharp(image)
    .resize({ width: 1120, withoutEnlargement: true })
    .png()
    .toFile(".out/new-" + name + ".png");
}
async function save() {
  await key("Meta+s");
  await find(".saved").first().waitFor();
  await page.waitForFunction(() => document.querySelector(".saved")?.textContent !== "Сохранение…");
  assert.equal(await find(".save-error").count(), 0);
}
try {
  await launch();
  await button("Открыть примеры").click();
  await find(".cm-content").waitFor();
  await tool("graph");
  const node = (id) => find('.graph-node[data-id="' + id + '"]');
  const stop = () => find(".graph-surface[data-moving=false]").waitFor();
  const centre = async (locator) => {
    const rect = await locator.boundingBox();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  };
  await stop();
  await node("n0").waitFor();
  assert.equal(await find(".graph-modes,[data-mode]").count(), 0);
  assert.equal(await find(".graph-node").count(), 13);
  assert.match(await find(".graph-totals").innerText(), /16 связей/);
  await shot("network");
  await node("n0").hover();
  await find(".graph-preview[data-id=n0]").waitFor();
  assert.equal(await node("n2").getAttribute("data-tone"), "near");
  assert.equal(await node("n11").getAttribute("data-tone"), "dim");
  await shot("hover");
  await node("n0").click({ button: "right" });
  await find(".graph-menu").waitFor();
  await shot("actions");
  await button("Закрепить узел").click();
  const p = await centre(node("n0"));
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 58, p.y - 32, { steps: 10 });
  await page.mouse.up();
  await save();
  const after = await centre(node("n0"));
  assert.ok(after.x - p.x > 48, "node follows pointer");
  assert.equal((await index()).prefs.graph.pins[0].id, "n0");
  assert.equal(await find(".graph").count(), 1);
  await stop();
  await button("Настройки графа").click();
  await page.getByLabel("Направление ссылок").check();
  await shot("settings");
  await button("Закрыть настройки").click();
  const scale = async () => parseInt(await find(".graph-percent").innerText());
  const initialScale = await scale();
  await button("Увеличить").click();
  await page.waitForFunction(
    (k) => parseInt(document.querySelector(".graph-percent").innerText) >= k * 1.22,
    initialScale,
  );
  const larger = await scale();
  await button("Вписать граф").click();
  await page.waitForFunction(
    (k) => parseInt(document.querySelector(".graph-percent").innerText) < k * 0.92,
    larger,
  );
  await find(".graph-surface[data-camera=idle]").waitFor();
  await stop();
  await node("n3").click({ button: "right" });
  await button("Связать с…").click();
  await node("n0").click();
  await find(".graph-notice").filter({ hasText: "уже есть" }).waitFor();
  await key("Escape");
  const source = await centre(node("n3")),
    target = await centre(node("n1"));
  const original = await note("Акустика");
  await page.keyboard.down("Shift");
  await page.mouse.move(source.x, source.y);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 14 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await button("Добавить ссылку").waitFor();
  assert.equal(await note("Акустика"), original);
  await shot("connect");
  await button("Добавить ссылку").click();
  await find(".graph-totals").filter({ hasText: "17 связей" }).waitFor();
  await save();
  assert.ok((await note("Акустика")).trim().endsWith("[[Свет и цвет]]"));
  await button("Отменить").click();
  await find(".graph-totals").filter({ hasText: "16 связей" }).waitFor();
  await save();
  assert.equal(await note("Акустика"), original);
  await find(".graph-search input").fill("Свет и цвет");
  await key("Enter");
  await find(".graph-notice").filter({ hasText: "Свет и цвет" }).waitFor();
  await find(".graph-open").click();
  await find(".tab.selected").filter({ hasText: "Свет и цвет" }).waitFor();
  await find(".tab button[role=tab]").filter({ hasText: "Домашняя студия" }).click();
  await tool("tasks");
  const task = "Заказать столешницу";
  await find(".task-card")
    .filter({ hasText: task })
    .dragTo(find(".task-column[data-status=doing] .task-column-head"), { steps: 14 });
  await find(".task-card[data-status=doing]").filter({ hasText: task }).waitFor();
  await save();
  assert.ok((await note("Домашняя студия")).includes("<!-- ordn:doing -->"));
  await shot("board");
  await button("К заметкам").click();
  await find(".md-check.in-progress").waitFor();
  assert.ok(!(await find(".cm-content").innerText()).includes("ordn:doing"));
  await tool("tasks");
  await button("Таблица").click();
  await find(".task-row").filter({ hasText: task }).getByRole("checkbox").click();
  await find(".task-row[data-status=done]").filter({ hasText: task }).waitFor();
  await button("Новая задача").click();
  await find(".task-name").fill("Оформить проект");
  await find(".task-choices [data-status=doing]").click();
  await find(".task-editor button[type=submit]").click();
  await save();
  const md = await note("Домашняя студия");
  assert.ok(md.includes("- [x] " + task) && md.includes("Оформить проект <!-- ordn:doing -->"));
  await shot("table");
  await key("Meta+3");
  await find(".cv-stage").waitFor();
  await shot("canvas");
  const count = await find(".cv-card").count();
  await find(".sidebar .project .note-row[title='План недели']").dragTo(find(".cv-stage"), {
    steps: 14,
    targetPosition: { x: 430, y: 418 },
  });
  await page.waitForFunction((count) => document.querySelectorAll(".cv-card").length === count + 1, count);
  await find(".cv-card").filter({ hasText: "План недели" }).waitFor();
  await button("Добавить текст (T)").click();
  await find(".cv-card textarea").fill("Мои идеи для проекта");
  await key("Escape");
  await save();
  assert.ok(JSON.stringify((await index()).prefs.canvas).includes("Мои идеи для проекта"));
  await key("Meta+n");
  await find(".cm-placeholder").waitFor();
  await type("# Математика\n\n");
  await key("Meta+Shift+m");
  await type("\\fra");
  await find(".cm-tooltip-autocomplete li[aria-selected]").filter({ hasText: "frac" }).waitFor();
  await key("Enter");
  await type("1");
  await key("Tab");
  await type("2");
  await key("Tab");
  await key("Meta+ArrowDown");
  await key("Enter");
  await key("Enter");
  await key("Meta+Alt+m");
  await type("\\int_{0}^{1} x^2 \\, dx = \\frac{1}{3}");
  await key("Meta+ArrowDown");
  await key("Enter");
  await find(".md-math-inline .katex").waitFor();
  await find(".md-math-block .katex").waitFor();
  await save();
  const text = await note("Математика");
  assert.ok(text.includes("$\\frac{1}{2}$"), text);
  assert.ok(text.includes("$$\n\\int_"), text);
  await tool("plots");
  await find(".plots canvas").waitFor();
  await shot("plots");
  await page.getByLabel("Функция 1", { exact: true }).fill("sin(x)");
  await button("Вставить в заметку").click();
  await find(".md-plot canvas").waitFor();
  await save();
  await shot("math");
  assert.ok((await note("Математика")).includes("```plot\nsin(x)"));
  await key("Meta+e");
  await find(".source").waitFor();
  assert.equal(await find(".md-plot, .md-math").count(), 0);
  await key("Meta+e");
  await button("В графики ↗").click();
  assert.equal(await page.getByLabel("Функция 1", { exact: true }).inputValue(), "sin(x)");
  await page.getByLabel("Функция 1", { exact: true }).fill("cos(x)");
  await button("Обновить график").click();
  await find(".md-plot canvas").waitFor();
  await save();
  assert.equal(await find(".md-plot").count(), 1);
  assert.ok((await note("Математика")).includes("```plot\ncos(x)"));
  await app.close();
  await launch();
  await find(".md-plot canvas").waitFor();
  await find(".md-math-block .katex").waitFor();
  await tool("canvas");
  await find(".cv-card").filter({ hasText: "Мои идеи для проекта" }).waitFor();
  await tool("tasks");
  await find(".task-row[data-status=doing]").filter({ hasText: "Оформить проект" }).waitFor();
  await tool("graph");
  await stop();
  await node("n0").click({ button: "right" });
  await button("Открепить узел").click();
  await button("Настройки графа").click();
  assert.ok(await page.getByLabel("Направление ссылок").isChecked());
  await button("Закрыть настройки").click();
  await node("n1").click();
  await find(".tab.selected").filter({ hasText: "Свет и цвет" }).waitFor();
  await tool("graph");
  for (const id of ["graph", "canvas", "tasks", "plots"]) {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(740, 560));
    if (id !== "graph") await tool(id);
    await shot("small-" + id);
    assert.ok(
      await find("." + id).evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      id + " horizontal overflow",
    );
  }
  await app.close();
  const empty = join(profile, "empty");
  await launch(empty);
  await tool("graph");
  await find(".graph-empty").waitFor();
  await tool("canvas");
  await find(".cv-empty").waitFor();
  await key("t");
  await find(".cv-card textarea").fill("Карта проекта");
  await key("Escape");
  await key("Meta+z");
  await find(".cv-empty").waitFor();
  await key("Meta+Shift+z");
  await find(".cv-card").filter({ hasText: "Карта проекта" }).waitFor();
  await tool("tasks");
  await button("Новая задача").click();
  await find(".task-name").fill("Первая задача");
  await find(".task-choices [data-status=doing]").click();
  await find(".task-editor button[type=submit]").click();
  await find(".task-card[data-status=doing]").waitFor();
  await save();
  const first = join(empty, "Notes", "Заметки", "Задачи.md");
  assert.ok((await readFile(first, "utf8")).includes("- [ ] Первая задача <!-- ordn:doing -->"));
  await app.close();
  await launch(empty);
  await find(".md-check.in-progress").click();
  await save();
  assert.equal((await readFile(first, "utf8")).trim(), "# Задачи\n\n- [x] Первая задача");
  await tool("tasks");
  await find(".task-card[data-status=done]").filter({ hasText: "Первая задача" }).waitFor();
  await tool("canvas");
  await find(".cv-card").filter({ hasText: "Карта проекта" }).waitFor();
  console.log("Empty library, first task, canvas undo/redo and persistence passed.");
  assert.deepEqual(errors, []);
  console.log(
    "Graph navigation, hover, pinning, wiki link creation and undo, kanban drag, task editing, Markdown sync, canvas, math shortcuts, plots, narrow window and restart passed.",
  );
} catch (error) {
  console.error(errors);
  if (page && !page.isClosed()) {
    console.error((await find("body").innerText()).slice(0, 1600));
    await shot("fail");
  }
  throw error;
} finally {
  await app?.close().catch(() => {});
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
