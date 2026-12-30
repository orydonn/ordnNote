import test from "node:test";
import assert from "node:assert/strict";
import { projectTasksText } from "../src/app/documents.js";
import { projectTasks, readTasks, rewriteTask } from "../src/app/tasks/markdown.js";
import { indexNote } from "../src/app/noteIndex.js";

const group = "Проект";
const overview = { id: "summary", group, text: projectTasksText([], group) };

test("the template is Markdown, scoped by its folder, and creates no task copies", () => {
  assert.equal(overview.text, "# Задачи проекта\n\n```project-tasks\n```\n\n");
  assert.equal(projectTasksText([overview], "Другая папка"), overview.text);
  assert.match(projectTasksText([overview], group), /^# Задачи проекта 2\n/);
  assert.deepEqual(readTasks(overview), []);
  assert.equal(indexNote(overview).projectTasks, true);
  assert.equal(indexNote({ text: overview.text.replaceAll("\n", "\r\n") }).projectTasks, true);
});

test("code examples and incomplete project task fences stay ordinary Markdown", () => {
  for (const text of [
    "```project-tasks",
    "```project-tasks\n- [ ] Пример\n```",
    "~~~md\n" + overview.text + "~~~",
    "    ```project-tasks\n    ```",
  ]) {
    assert.equal(indexNote({ text }).projectTasks, false);
  }
});

test("a project keeps nested tasks, repeated labels and file order with exact source positions", () => {
  const item = "- [ ] Проверить";
  const first = {
    id: "a",
    group,
    text: ["# План", "", item, "  " + item, "- [X] Готово", "", "```md", item, "```"].join("\r\n"),
  };
  const board = { id: "b", group, kind: "kanban", text: "# План\n\n" + item + " <!-- ordn:doing -->" };
  const notes = [
    { ...overview, text: overview.text + item },
    first,
    { ...first, id: "outside", group: "Другое" },
    { ...first, id: "drawing", kind: "canvas" },
    board,
  ];
  const { open, completed } = projectTasks(notes, overview);
  assert.equal(open.count, 3);
  assert.equal(completed.count, 1);
  assert.deepEqual(
    open.groups.map(({ source, tasks }) => [source.id, tasks.map((t) => t.status)]),
    [
      ["a", ["todo", "todo"]],
      ["b", ["doing"]],
    ],
  );
  const next = rewriteTask(open.groups[0].tasks[1], { status: "done" });
  assert.equal(next, first.text.replace("  - [ ]", "  - [x]"));
  assert.equal(projectTasks(notes, { ...overview, group: "Нет" }).open.count, 0);
});
