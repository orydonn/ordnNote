import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { appendTask, doingSuffix, readTasks, removeTask, rewriteTask } from "../src/app/tasks/markdown.js";
import { canUseTaskShortcuts } from "../src/app/tasks/shortcuts.js";

// Render the task components in memory, without a browser or a workspace.
const jsx = registerHooks({
  load(url, context, next) {
    if (!url.endsWith(".jsx")) return next(url, context);
    const { code } = transformSync(readFileSync(new URL(url), "utf8"), { loader: "jsx" });
    return { format: "module", source: code, shortCircuit: true };
  },
});
const { Tasks } = await import("../src/app/tasks/Tasks.jsx");
const { TaskPopup } = await import("../src/app/tasks/TaskPopup.jsx");
jsx.deregister();
const render = (component, props) => renderToStaticMarkup(createElement(component, props));

const parse = (text, id = "test") => readTasks({ text, id, group: "Проект" });
const fields = (text) => parse(text).map(({ text, status }) => [text, status]);

const board = { id: "board", kind: "kanban", group: "Проект", text: "# Релиз\n\n" };
const local = { local: true, activeId: board.id, notes: [board] };

test("an empty kanban opens with three columns ready for new tasks", () => {
  const html = render(Tasks, local);
  assert.match(html, /aria-label="Новая задача"/);
  assert.match(html, /aria-label="Поиск задач"/);
  assert.match(html, /title="Фильтр по статусу"/);
  assert.deepEqual(
    [...html.matchAll(/class="task-column" data-status="(\w+)"/g)].map((m) => m[1]),
    ["todo", "doing", "done"],
  );
  assert.equal(html.match(/class="task-placeholder"/g).length, 3);
  assert.doesNotMatch(html, /Пока нет задач|Релиз/);
  assert.match(render(Tasks, { notes: [board] }), /Пока нет задач/);
});

test("local cards and sorted rows omit the source, global tasks include every document", () => {
  const note = { ...board, text: board.text + "- [x] Сдать\n- [ ] Проверить" };
  const other = { id: "other", text: "# Звонки\n\n- [ ] Позвонить" };
  const value = { view: "table", sort: { field: "status" } };
  const cards = render(Tasks, { ...local, notes: [note] });
  assert.match(cards, /draggable="true"/);
  assert.doesNotMatch(cards, /task-source|Релиз/);
  const table = render(Tasks, { ...local, notes: [note], value });
  assert.equal(table.match(/role="columnheader"/g).length, 2);
  assert.equal(table.match(/role="cell"/g).length, 4);
  assert.match(table, /Проверить.*Сдать/);
  assert.doesNotMatch(table, /task-source|Релиз/);
  const global = render(Tasks, { notes: [note, other], value });
  assert.equal(global.match(/role="columnheader"/g).length, 3);
  assert.equal(global.match(/class="task-source"/g).length, 3);
  assert.match(global, /Релиз/);
  assert.match(global, /Звонки/);
});

test("only global task forms offer a note selector, even with one document", () => {
  for (const kind of ["editor", "filter"]) {
    const popup = { kind, noteId: board.id, status: "doing" };
    const props = { ...local, popup, filter: { noteId: "", status: "" } };
    const html = render(TaskPopup, props);
    assert.doesNotMatch(html, /Заметка|Релиз/);
    assert.match(html, /aria-label="Статус"/);
    assert.match(html, /К выполнению.*В работе.*Готово/);
    assert.match(render(TaskPopup, { ...props, local: false }), /aria-label="Заметка"/);
  }
});

test("workspace dialogs and hidden documents block task shortcuts", () => {
  const target = {
    closest: () => null,
    ownerDocument: { querySelector: () => null },
  };
  const event = { metaKey: true };
  assert.ok(canUseTaskShortcuts(event, target));
  assert.ok(canUseTaskShortcuts({ ctrlKey: true }, target));
  for (const flag of ["shiftKey", "altKey", "defaultPrevented", "isComposing"]) {
    assert.equal(canUseTaskShortcuts({ ...event, [flag]: true }, target), false);
  }
  target.ownerDocument.querySelector = (selector) => selector === ".workbench .overlay";
  assert.equal(canUseTaskShortcuts(event, target), false);
  target.ownerDocument.querySelector = () => null;
  target.closest = (selector) => selector === "[hidden]";
  assert.equal(canUseTaskShortcuts(event, target), false);
});

test("tasks use Markdown list semantics and ignore code, inline examples and HTML blocks", () => {
  const text = [
    "# Проект",
    "",
    "Обычный текст - [ ] не задача",
    "`- [ ] пример`",
    "",
    "    - [x] код с отступом",
    "",
    "````md",
    "- [ ] пример",
    "```",
    "- [x] внутри четырёх обратных кавычек",
    "````",
    "",
    "> ~~~js",
    "> - [ ] в цитате с кодом",
    "> ~~~",
    "",
    "<!--",
    "- [ ] комментарий",
    "-->",
    "",
    "- [ ] Начать",
    "  + [X] Подзадача",
    "    * [ ] Ещё один уровень",
    "",
    "> 1. [ ] В цитате",
    "",
    "1) [x] **Готово**",
    "2) [ ] \t`код` в названии",
    "",
    "- [ ]без пробела",
    "",
    "~~~",
    "- [ ] незакрытый блок",
  ].join("\n");
  assert.deepEqual(fields(text), [
    ["Начать", "todo"],
    ["Подзадача", "done"],
    ["Ещё один уровень", "todo"],
    ["В цитате", "todo"],
    ["**Готово**", "done"],
    ["`код` в названии", "todo"],
  ]);
});

test("doing metadata applies only at the end of the task and a checked box takes precedence", () => {
  const mark = " <!-- ordn:doing -->";
  const sign = "- [ ] Рисунок" + mark + "  ";
  assert.equal(doingSuffix.exec(sign).index, sign.indexOf(mark));
  assert.equal(doingSuffix.exec(sign)[0], mark);
  assert.deepEqual(fields([sign, "- [X] План" + mark, "- [ ] До" + mark + " после"].join("\n")), [
    ["Рисунок", "doing"],
    ["План", "done"],
    ["До" + mark + " после", "todo"],
  ]);
  const [checked] = parse("- [x] Готово" + mark);
  assert.equal(rewriteTask(checked, { status: "todo" }), "- [ ] Готово");
});

test("editing duplicate lines preserves the rest of the exact Markdown including CRLF", () => {
  const head = "# Проект\r\n\r\n1. [X] \t**Дубль**  \r\n";
  const tail = "\r\n   - [ ] дочерняя задача\r\n\r\nПодвал\r\n";
  const text = head + "2. [X] \t**Дубль**  " + tail;
  const [first, second] = parse(text);
  assert.equal(second.source, "Проект");
  assert.notEqual(first.key, second.key);
  assert.notEqual(first.key, parse(text, "другая")[0].key);
  assert.equal(rewriteTask(second, { text: "Новый" }), head + "2. [X] \tНовый  " + tail);
  const doing = rewriteTask(second, { status: "doing" });
  assert.equal(doing, head + "2. [ ] \t**Дубль** <!-- ordn:doing -->  " + tail);
  assert.equal(rewriteTask(parse(doing)[1], { status: "done" }), head + "2. [x] \t**Дубль**  " + tail);
  assert.equal(rewriteTask(parse(doing)[1], { status: "todo" }), head + "2. [ ] \t**Дубль**  " + tail);
});

test("new tasks are real checkboxes and respect surrounding newlines", () => {
  const first = appendTask("", { text: "  Первая  ", status: "doing" });
  assert.equal(first, "# Задачи\n\n- [ ] Первая <!-- ordn:doing -->");
  assert.deepEqual(fields(first), [["Первая", "doing"]]);
  assert.equal(appendTask("# N\r\n", { text: "Сделано", status: "done" }), "# N\r\n\r\n- [x] Сделано\r\n");
  assert.equal(appendTask("- [x] A\n", { text: "B" }), "- [x] A\n- [ ] B\n");
  assert.equal(appendTask("# N\n\n", { text: "B" }), "# N\n\n- [ ] B\n");
  assert.equal(appendTask("Заголовок", { text: "B" }), "Заголовок\n\n- [ ] B");
  assert.throws(() => appendTask("", { text: " " }));
  assert.throws(() => appendTask("", { text: "A\n- [x] B" }));
  assert.throws(() => appendTask("", { text: "Текст <!-- ordn:doing -->" }));
  for (const prefix of ["~~~md\nстрока", "# N\n\n```", "<!-- комментарий", "<pre>\nabc"]) {
    assert.throws(() => appendTask(prefix, { text: "Внутри кода" }), /блок/);
  }
});

test("a move removes just one source line and will not orphan nested content", () => {
  const source = "# A\r\n\r\n- [ ] Первая\r\n- [ ] Вторая\r\n- [ ] Третья";
  const [, second, third] = parse(source);
  assert.equal(removeTask(second), "# A\r\n\r\n- [ ] Первая\r\n- [ ] Третья");
  assert.equal(removeTask(third), "# A\r\n\r\n- [ ] Первая\r\n- [ ] Вторая\r\n");
  assert.deepEqual(fields(appendTask("# B", second)), [["Вторая", "todo"]]);
  for (const value of ["- [ ] A\n  - [x] B", "- [ ] A\nпродолжение", "> - [ ] A", "- - [ ] A"]) {
    const [task] = parse(value);
    assert.throws(() => removeTask(task));
    assert.equal(rewriteTask(task, { status: "done" }), value.replace("[ ]", "[x]"));
  }
});

test("an edit in a large note is reflected on a fresh read without duplicating tasks", () => {
  const text = "# Большая\n\n" + "- [ ] Элемент\n".repeat(10000);
  const note = { id: "many", text };
  const tasks = readTasks(note);
  assert.equal(tasks.length, 10000);
  assert.equal(readTasks(note), tasks);
  const next = readTasks({ ...note, text: rewriteTask(tasks.at(-1), { status: "doing" }) });
  assert.equal(next.length, tasks.length);
  assert.equal(next.at(-1).status, "doing");
  assert.equal(next.at(-2).status, "todo");
  assert.equal(note.text, text);
});
