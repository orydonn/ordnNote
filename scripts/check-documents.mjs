import { _electron as electron } from "playwright-core";
import { executablePath } from "./bundle-path.mjs";
import { mkdtemp, writeFile, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import assert from "node:assert/strict";
const profile = await mkdtemp(join(await realpath(tmpdir()), "ordn-documents-"));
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
const key = (k) => page.keyboard.press(k);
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
const surface = () => find(".sketch-host .excalidraw canvas.interactive");
const readDocument = (file, group = "Заметки") => readFile(join(profile, "Notes", group, file), "utf8");
const scene = async (name, group) => JSON.parse(await readDocument(name + ".excalidraw", group));
const row = (name) => find('.project .note-row[title="' + name + '"]');
const choose = (kind) => find(".context [data-create=" + kind + "]").click();
const addTask = async (text) => {
  await button("Новая задача").click();
  await find(".task-name").fill(text);
  await find(".task-editor button[type=submit]").click();
  await find(".task-card").filter({ hasText: text }).waitFor();
};
const rename = async (name) => {
  await find(".rename-doc").click();
  await find(".create input").fill(name);
  await key("Enter");
  await row(name).waitFor();
};
try {
  await launch();
  await button("Создать").click();
  await shot("chooser");
  await choose("canvas");
  await surface().waitFor();
  await settled();
  await shot("canvas");
  const box = await surface().boundingBox();
  await key("r");
  await page.mouse.move(box.x + 320, box.y + 210);
  await page.mouse.down();
  await page.mouse.move(box.x + 524, box.y + 380, { steps: 10 });
  await page.mouse.up();
  await save();
  assert.equal((await scene("Холст")).elements[0]?.type, "rectangle");
  await rename("Эскиз");
  await save();
  await key("Meta+3");
  await row("Холст").waitFor();
  await surface().waitFor();
  await save();
  assert.equal((await scene("Холст")).elements.length, 0);
  assert.equal((await scene("Эскиз")).elements.length, 1);
  await key("p");
  await page.mouse.move(box.x + 400, box.y + 245);
  await page.mouse.down();
  await page.mouse.move(box.x + 520, box.y + 320, { steps: 10 });
  await page.mouse.up();
  await key("t");
  await page.mouse.click(box.x + 315, box.y + 370);
  await find(".excalidraw textarea").first().waitFor();
  await page.keyboard.insertText("Текст на холсте");
  await key("Escape");
  await settled();
  await save();
  const freehand = (await scene("Холст")).elements;
  assert.ok(freehand.some((el) => el.type === "freedraw" && el.points.length >= 2));
  assert.ok(freehand.some((el) => el.text === "Текст на холсте"));
  await key("Meta+n");
  await find(".cm-content").waitFor();
  await page.keyboard.insertText("# План комнаты\n\nРазместить мебель");
  await row("План комнаты").waitFor();
  await row("Эскиз").click();
  await surface().waitFor();
  await settled();
  await row("План комнаты").dragTo(surface(), {
    targetPosition: { x: box.width * 0.75, y: box.height * 0.68 },
    steps: 15,
  });
  await settled();
  await save();
  const data = await index();
  const ref = data.notes.find((n) => n.file === "План комнаты.md");
  const elements = (await scene("Эскиз")).elements;
  assert.ok(elements.some((n) => n.customData?.noteId === ref.id && n.link === "ordnnote://note/" + ref.id));
  assert.ok(elements.some((n) => n.text?.includes("Разместить мебель")));
  await shot("linked-drawing");
  await row("Холст").click();
  await surface().waitFor();
  await row("Эскиз").click();
  await surface().waitFor();
  await settled();
  // Excalidraw draws the link target immediately outside the upper-right corner of a card.
  await surface().click({ position: { x: box.width * 0.75 + 145, y: box.height * 0.68 - 87 } });
  await find(".cm-content").waitFor();
  await row("Эскиз").click();
  await surface().waitFor();
  await row("Эскиз").click({ button: "right" });
  await button("Дублировать").click();
  await row("Эскиз (копия)").waitFor();
  await save();
  assert.deepEqual((await scene("Эскиз (копия)")).elements, elements);
  await row("Эскиз (копия)").click({ button: "right" });
  await button("В архив").click();
  await row("Эскиз (копия)").waitFor({ state: "detached" });
  await button("Новая вкладка").click();
  await choose("kanban");
  await find(".task-column").first().waitFor();
  assert.equal(await find(".task-column").count(), 3);
  assert.equal(await find(".task-card").count(), 0);
  await addTask("Заказать кресло");
  await find(".task-card").dragTo(find(".task-column[data-status=doing] .task-column-head"), { steps: 12 });
  await find(".task-card[data-status=doing]").waitFor();
  await addTask("Проверить размеры");
  await rename("Ремонт");
  await shot("kanban");
  await button("Таблица").click();
  await find(".task-row").first().waitFor();
  await save();
  assert.match(await readDocument("Ремонт.md"), /Заказать кресло <!-- ordn:doing -->/);
  await button("Создать в папке «Заметки»").click();
  await choose("kanban");
  await find(".task-column").first().waitFor();
  assert.equal(await find(".task-card").count(), 0);
  await addTask("Собрать рюкзак");
  await save();
  assert.doesNotMatch(await readDocument("Ремонт.md"), /рюкзак/);
  assert.doesNotMatch(await readDocument("Канбан.md"), /кресло/);
  await key("Meta+Alt+n");
  await find(".context [data-create=markdown]").waitFor();
  await key("Escape");
  assert.equal(await find(".sidebar [data-tool]").count(), 1);
  for (const kind of ["canvas", "kanban", "markdown"])
    assert.ok(await find(".project .doc-icon." + kind).count());
  await app.close();
  app = null;

  // Upgrade two legacy boards from the old index in the same disposable library.
  const snapshot = await index();
  snapshot.prefs.canvas = {
    active: "studio",
    boards: [
      {
        id: "studio",
        name: "Архитектура",
        cards: [
          { id: "a", x: 0, y: 0, noteId: ref.id },
          { id: "b", x: 400, y: 175, text: "Дубовая полка", color: "mint" },
        ],
        edges: [{ id: "arrow", from: "a", to: "b" }],
      },
      { id: "second", name: "Старая доска", cards: [], edges: [] },
    ],
  };
  await writeFile(join(profile, "Notes", ".ordnnote.json"), JSON.stringify(snapshot));
  await launch();
  await find(".task-card").filter({ hasText: "рюкзак" }).waitFor();
  await row("Ремонт").click();
  await find(".task-row[data-status=doing]").waitFor();
  assert.equal(await find(".task-row[data-status]").count(), 2);
  await row("Архитектура").click();
  await surface().waitFor();
  await settled();
  const old = await scene("Архитектура", "Холсты");
  assert.ok(old.elements.some((n) => n.text === "Дубовая полка"));
  assert.ok(
    old.elements.some(
      (n) => n.type === "arrow" && n.startBinding?.elementId === "a" && n.endBinding?.elementId === "b",
    ),
  );
  assert.equal((await scene("Старая доска", "Холсты")).elements.length, 0);
  await shot("migrated");
  await row("Эскиз").click();
  await surface().waitFor();
  await save();
  assert.deepEqual((await scene("Эскиз")).elements, elements);
  await app.close();
  app = null;
  await launch();
  await surface().waitFor();
  assert.equal((await index()).notes.length, snapshot.notes.length + 2);
  assert.deepEqual((await scene("Холст")).elements, freehand);
  await button("Граф").click();
  await find(".graph-totals").filter({ hasText: "2 связи" }).waitFor();
  await key("Meta+Shift+n");
  await find(".create input").fill("Дача");
  await find(".folder-kinds button").filter({ hasText: "Канбан" }).click();
  await find(".create button[type=submit]").click();
  await find(".task-column").first().waitFor();
  await save();
  assert.ok((await index()).notes.some((n) => n.group === "Дача" && n.kind === "kanban"));
  assert.deepEqual(errors, []);
  console.log(
    "Independent diagrams, note drop, duplicate, archive, local kanban drag, persisted table, shortcuts and one-time migration passed.",
  );
} finally {
  if (errors.length) console.error(errors.map((e) => e.slice(0, 250)));
  if (page && !page.isClosed()) await shot("documents-end").catch(() => {});
  if (app) await app.close();
  await rm(profile, { recursive: true, force: true });
}
