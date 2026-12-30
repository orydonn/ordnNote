import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron } from "playwright-core";
import { executablePath } from "./bundle-path.mjs";
import { defaults } from "../src/app/model.js";
import { createVault } from "../vault.cjs";

const packaged = process.argv.includes("--bundle");
const profile = await mkdtemp(join(await realpath(tmpdir()), "ordnnote-project-tasks-"));
const notes = join(profile, "Notes");
const read = (name) => readFile(join(notes, "Ремонт", name + ".md"), "utf8");
const doc = (id, text, group = "Ремонт") => ({ id, text, group, star: false, updated: Date.now() });
const plan = doc(
  "plan",
  "# План\n\n```md\n- [ ] Пример из кода\n```\n\n- [x] Согласовать эскиз\n- [ ] Снять размеры",
);
const board = {
  ...doc("board", "# Доска\n\n- [ ] Купить краску\n- [ ] Собрать шкаф <!-- ordn:doing -->"),
  kind: "kanban",
};
const extra = "\n- [ ] Уточнить сроки";
const errors = [];
let page;

async function session(run) {
  const app = await electron.launch({
    cwd: join(import.meta.dirname, ".."),
    env: { ...process.env, ORDN_TEST_BACKGROUND: "1" },
    ...(packaged ? { executablePath } : {}),
    args: ["--user-data-dir=" + profile, ...(packaged ? [] : ["."])],
    timeout: 18000,
  });
  try {
    assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), profile);
    page = await app.firstWindow({ timeout: 15000 });
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await run();
  } finally {
    await app.close();
  }
  assert.deepEqual(errors, []);
}

const active = (name) => page.locator(`.project .note-row[aria-current=page][title="${name}"]`).waitFor();
const block = () => page.locator(".live .cm-content .md-project-tasks");
const task = (name) => block().locator(".project-task").filter({ hasText: name });
async function save() {
  await page.keyboard.press("ControlOrMeta+s");
  await page.locator(".saved").filter({ hasText: "Сохранено" }).waitFor();
}
async function checkGroups(expected) {
  await block().locator(".project-task").first().waitFor();
  // A group starts at its source link. Neither the file order nor the task order matters.
  const groups = await block()
    .locator(".project-task-source, .project-task")
    .evaluateAll((items) => {
      const result = [];
      for (const item of items) {
        if (item.matches(".project-task-source")) result.push({ source: item.textContent, tasks: [] });
        else result.at(-1).tasks.push(item.textContent);
      }
      return result;
    });
  assert.equal(groups.length, Object.keys(expected).length);
  for (const [name, titles] of Object.entries(expected)) {
    const group = groups.find((g) => g.source.includes(name));
    assert.equal(group?.tasks.length, titles.length, name);
    for (const title of titles)
      assert.ok(
        group.tasks.some((text) => text.includes(title)),
        title,
      );
  }
}
async function complete(name) {
  await task(name).locator("[role=checkbox]").click();
  await task(name).waitFor({ state: "detached" });
}
const remaining = { План: ["Уточнить сроки"], Доска: ["Купить краску"] };

try {
  createVault(notes).save({
    notes: [
      doc("other", "# Поездка\n\n- [ ] Купить билеты", "Отдых"),
      plan,
      board,
      doc("old", "# Архивная\n\n- [ ] Вернуть образцы"),
    ],
    prefs: {
      ...defaults,
      groups: ["Отдых", "Ремонт"],
      activeId: "other",
      tabs: ["other"],
      archived: ["old"],
    },
  });
  await session(async () => {
    await active("Поездка");
    await page.getByRole("button", { name: "Создать в папке «Ремонт»", exact: true }).click();
    await page
      .locator('.context [data-create="project-tasks"]')
      .filter({ hasText: "Задачи проекта" })
      .click();
    await active("Задачи проекта");
    await checkGroups({ План: ["Снять размеры"], Доска: ["Купить краску", "Собрать шкаф"] });
    await save();
    const summary = await read("Задачи проекта");
    assert.match(summary, /^# Задачи проекта\s+```project-tasks\s+```\s*$/);

    await block().locator(".project-task-source").filter({ hasText: "План" }).click();
    await active("План");
    await page.locator(".cm-content").press(process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End");
    await page.keyboard.insertText(extra);
    await save();
    assert.equal(await read("План"), plan.text + extra);
    await page.getByRole("tab", { name: "Задачи проекта.md" }).click();
    await task("Уточнить сроки").waitFor();
    await complete("Снять размеры");
    await complete("Собрать шкаф");
    await checkGroups(remaining);
    await save();
    assert.equal(await read("План"), plan.text.replace("[ ] Снять размеры", "[x] Снять размеры") + extra);
    assert.equal(
      await read("Доска"),
      board.text.replace("[ ] Собрать шкаф <!-- ordn:doing -->", "[x] Собрать шкаф"),
    );
    assert.equal(await read("Задачи проекта"), summary);
  });

  await session(async () => {
    await active("Задачи проекта");
    await checkGroups(remaining);
    await block()
      .getByRole("button", { name: /Выполненные/ })
      .click();
    await checkGroups({ План: ["Согласовать эскиз", "Снять размеры"], Доска: ["Собрать шкаф"] });
    await task("Снять размеры").getByRole("checkbox").click();
    await block()
      .getByRole("button", { name: /Открытые/ })
      .click();
    await task("Снять размеры").locator(".project-task-text").click();
    await active("План");
    // The text link should put the cursor on this exact task, not at the end of the file.
    await page.keyboard.insertText(" окна");
    await save();
    assert.equal(await read("План"), plan.text + " окна" + extra);
    await page.getByRole("tab", { name: "Задачи проекта.md" }).click();
    await task("Снять размеры окна").waitFor();
    await page.keyboard.press("ControlOrMeta+e");
    const source = page.locator(".source .cm-content");
    await source
      .locator(".cm-line")
      .filter({ hasText: /^```project-tasks\s*$/ })
      .waitFor();
    assert.ok(await source.isEditable());
    assert.equal(await source.locator(".md-project-tasks").count(), 0);
    await source.press(process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End");
    await page.keyboard.insertText("Итоги недели");
    await page.keyboard.press("ControlOrMeta+e");
    await task("Снять размеры окна").waitFor();
    await page.getByRole("button", { name: "Действия с заметкой", exact: true }).click();
    await page.getByRole("button", { name: "Переместить в папку…" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Отдых" }).click();
    await checkGroups({ Поездка: ["Купить билеты"] });
    await complete("Купить билеты");
    await block().locator(".project-task-empty").waitFor();
    await save();
    assert.match(await readFile(join(notes, "Отдых", "Задачи проекта.md"), "utf8"), /Итоги недели$/);
  });
  console.log("Project task groups, source edits, completion, Markdown storage and restart passed.");
} finally {
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
