import test from "node:test";
import assert from "node:assert/strict";
import { runAgentOperation } from "../src/app/agentOperations.js";

const note = (id, text, group = "Проект", fields = {}) =>
  Object.freeze({ id, group, text, star: false, updated: 1, ...fields });
function workspace(
  prefs = {},
  notes = [
    note("a", "# План\n\n[[Бета]] [Б](Бета.md) [[Скрыто]] [[Убрано]]\n\n- [ ] Сверить", "Проект", {
      star: true,
    }),
    note("b", "# Бета\n\n[[План#Этап|назад]]\n\n- [x] Сверить", "Проект", { kind: "kanban" }),
    note("secret", "# Скрыто\n\n[[План]]\n\n- [ ] Секрет", "Другой"),
    note("archive", "# Убрано\n\n[[План]]\n\n- [ ] Секрет"),
  ],
) {
  return {
    notes: Object.freeze(notes),
    prefs: Object.freeze({
      agentAccess: "write",
      agentProject: "Проект",
      groups: ["Проект", "Другой", "Пустой"],
      archived: ["archive"],
      activeId: "a",
      ...prefs,
    }),
  };
}
function run(data, tool, args = {}, selection) {
  const response = runAgentOperation(data, { tool, args }, selection);
  assert.deepEqual(JSON.parse(JSON.stringify(response.result)), response.result);
  return response;
}
const read = (data, tool, args, selection) => run(data, tool, args, selection).result;
const ids = (items) => items.map((n) => n.id);
const denied = (data, tool, args, code) => assert.throws(() => run(data, tool, args), { code });

test("access is off by default, invalid settings fail closed and reads cannot write", () => {
  denied({ notes: [] }, "list_notes", {}, "FORBIDDEN");
  for (const agentAccess of [undefined, null, false, "off", "READ", "all", ["write"]])
    denied(workspace({ agentAccess }), "list_notes", {}, "FORBIDDEN");
  for (const agentProject of [null, false, [], ".", "../Проект", " "])
    denied(workspace({ agentProject }), "get_active_note", {}, "FORBIDDEN");
  const data = workspace({ agentAccess: "read" });
  const { id, revision } = read(data, "get_active_note");
  denied(data, "create_note", { project: "Проект", title: "Новая" }, "FORBIDDEN");
  denied(data, "append_note", { id, revision, text: "Ещё" }, "FORBIDDEN");
  denied(data, "edit_note", { id, revision, oldText: "План", newText: "Нет" }, "FORBIDDEN");
  denied(data, "set_task_status", { id, revision, line: 5, status: "done" }, "FORBIDDEN");
});

test("scope and archive apply before lookup, counts, filters, search, selection and edits", () => {
  const data = workspace();
  assert.deepEqual(read(data, "list_projects").items, [{ project: "Проект", count: 2 }]);
  assert.deepEqual(ids(read(data, "list_notes").items), ["a", "b"]);
  assert.equal(read(data, "search_notes", { query: "Секрет" }).total, 0);
  assert.deepEqual(ids(read(data, "get_tasks", { status: "all" }).items), ["a", "b"]);
  for (const id of ["secret", "archive", "missing", "План"]) {
    const hidden = workspace({ activeId: id });
    denied(hidden, "get_active_note", {}, "NOT_FOUND");
    assert.throws(() => read(hidden, "get_selection", {}, { from: 0, to: 1, text: "#" }), {
      code: "NOT_FOUND",
    });
    for (const tool of ["read_note", "get_links", "get_tasks"]) denied(data, tool, { id }, "NOT_FOUND");
    denied(data, "append_note", { id, revision: "x", text: "x" }, "NOT_FOUND");
  }
  for (const project of ["Другой", "Новый", "проект"]) {
    denied(data, "list_notes", { project }, "FORBIDDEN");
    denied(data, "get_tasks", { id: "a", project }, "FORBIDDEN");
    denied(data, "create_note", { project, title: "Х" }, "FORBIDDEN");
  }
  for (const agentProject of ["", undefined]) {
    const all = workspace({ agentProject });
    assert.deepEqual(read(all, "list_projects").items, [
      { project: "Проект", count: 2 },
      { project: "Другой", count: 1 },
      { project: "Пустой", count: 0 },
    ]);
    assert.deepEqual(ids(read(all, "list_notes", { project: "Другой" }).items), ["secret"]);
    denied(all, "get_tasks", { id: "a", project: "Другой" }, "NOT_FOUND");
    denied(all, "read_note", { id: "archive" }, "NOT_FOUND");
  }
});

test("metadata, search snippets and pagination expose only bounded plain fields", () => {
  const data = workspace();
  const active = read(data, "get_active_note");
  assert.equal(typeof active.revision, "string");
  assert.deepEqual(active, {
    id: "a",
    title: "План",
    project: "Проект",
    kind: "markdown",
    revision: active.revision,
  });
  assert.deepEqual(read(data, "list_notes", { limit: 1 }), { items: [active], total: 2, nextOffset: 1 });
  const page = read(data, "search_notes", { query: "  сВерИть ", limit: 1, offset: 1 });
  assert.equal(page.nextOffset, null);
  assert.equal(page.total, 2);
  assert.deepEqual(ids(page.items), ["b"]);
  assert.equal(page.items[0].kind, "kanban");
  assert.match(page.items[0].snippet, /Сверить/);
  assert.notEqual(page.items[0].revision, active.revision);
  assert.deepEqual(read(data, "list_notes", { offset: 5 }), { items: [], total: 2, nextOffset: null });
  const large = workspace({}, [note("a", "a".repeat(9000) + "Йога" + "b".repeat(9000))]);
  const [match] = read(large, "search_notes", { query: "и\u0306ога" }).items;
  assert.ok(match.title.length <= 256 && match.snippet.length <= 384);
  assert.match(match.snippet, /Йога/);
  const literal = workspace({}, [note("a", "İ".repeat(300) + "[A.*$]")]);
  const [hit] = read(literal, "search_notes", { query: "[a.*$]" }).items;
  assert.ok(hit.snippet.includes("[A.*$]"));
  assert.equal(read(literal, "search_notes", { query: "A.+" }).total, 0);
});

test("page limits also bound task labels and both directions of links", () => {
  const neighbors = Array.from({ length: 110 }, (_, i) => note("n" + i, "# N" + i + "\n\n[[План]]"));
  const links = neighbors.map((_, i) => "[[N" + i + "]]").join(" ");
  const text = "# План\n\n" + links + "\n\n- [ ] " + "x".repeat(5000);
  const data = workspace({}, [note("a", text), ...neighbors]);
  const notes = read(data, "list_notes");
  assert.equal(notes.items.length, 50);
  assert.equal(notes.nextOffset, 50);
  const graph = read(data, "get_links", { id: "a" });
  assert.ok(graph.truncated);
  for (const direction of ["incoming", "outgoing"]) {
    assert.equal(graph[direction].length, 100);
    assert.equal(graph[direction + "Total"], 110);
  }
  const [task] = read(data, "get_tasks").items;
  assert.ok(task.truncated && task.text.length <= 1024);
});

test("line ranges preserve exact text, editor selection offsets count UTF-16 and normalized breaks", () => {
  const text = "# A\r\n\r\n🌱\r\nСтрока\n";
  const data = workspace({}, [note("a", text)]);
  const result = read(data, "read_note", { id: "a" });
  assert.equal(result.text, text);
  assert.equal(result.lineCount, 5);
  assert.equal(read(data, "read_note", { id: "a", fromLine: 3, toLine: 4 }).text, "🌱\r\nСтрока");
  assert.equal(read(data, "read_note", { id: "a", toLine: 1 }).text, "# A");
  assert.equal(read(data, "read_note", { id: "a", fromLine: 5, toLine: 99 }).text, "");
  const selection = { from: 5, to: 9, text: "🌱\nС" };
  const selected = read(data, "get_selection", {}, { ...selection, extra: "не выдавать" });
  assert.deepEqual(selected, { ...read(data, "get_active_note"), ...selection, truncated: false });
  denied(data, "get_selection", {}, "NOT_FOUND");
  for (const stale of [{ text: "иная" }, { from: -1 }, { to: 99 }, { to: 2 }])
    assert.throws(() => read(data, "get_selection", {}, { ...selection, ...stale }), { code: "CONFLICT" });
});

test("large ranges stop at a complete line and a long single line is marked partial", () => {
  const first = "А".repeat(40000);
  const second = "Б".repeat(40000);
  const long = "x" + "🌿".repeat(50000);
  const data = workspace({ activeId: "b" }, [note("a", first + "\n" + second), note("b", long)]);
  const page = read(data, "read_note", { id: "a" });
  assert.equal(page.text, first);
  assert.equal(page.truncated, true);
  assert.equal(page.partialLine, false);
  assert.equal(page.nextLine, 2);
  assert.equal(read(data, "read_note", { id: "a", fromLine: page.nextLine }).text, second);
  const partial = read(data, "read_note", { id: "b" });
  assert.ok(partial.partialLine && partial.text.length <= 65536 && partial.text.isWellFormed());
  assert.ok(long.startsWith(partial.text));
  const selection = read(data, "get_selection", {}, { from: 0, to: long.length, text: long });
  assert.ok(selection.truncated);
  assert.equal(selection.text, partial.text);
});

test("links use the permitted graph, excluding code, duplicates, drawings, unresolved or hidden targets", () => {
  const initial = workspace();
  const drawing = JSON.stringify({
    elements: [{ link: "ordnnote://note/a" }, { link: "ordnnote://note/secret" }, { text: "личный рисунок" }],
  });
  const data = workspace({}, [
    ...initial.notes,
    note("canvas", "# Холст", "Проект", { kind: "canvas", drawing }),
    note("code", "# Код\n\n~~~md\n[[План]]\n~~~"),
  ]);
  const graph = read(data, "get_links", { id: "a" });
  assert.deepEqual(ids(graph.incoming), ["b", "canvas"]);
  assert.deepEqual(ids(graph.outgoing), ["b"]);
  assert.equal(graph.incomingTotal, 2);
  assert.equal(graph.outgoingTotal, 1);
  assert.doesNotMatch(JSON.stringify(graph), /Скрыто|Убрано|secret|archive|личный рисунок/);
  assert.deepEqual(ids(read(data, "get_links", { id: "canvas" }).outgoing), ["a"]);
  assert.equal(read(data, "read_note", { id: "canvas" }).drawing, undefined);
});

test("create returns an immutable vault-compatible document, without saving or changing the workspace", () => {
  const data = workspace({ agentProject: "" }, []);
  for (const kind of ["markdown", "kanban"]) {
    const { note: next, result } = run(data, "create_note", {
      project: "Новый",
      title: "План",
      kind,
      text: "## Детали",
    });
    assert.ok(Object.isFrozen(next));
    assert.match(next.id, /^[a-z0-9-]{1,60}$/);
    assert.equal(next.group, "Новый");
    assert.equal(next.text, "# План\n\n## Детали");
    assert.equal(next.kind, kind === "markdown" ? undefined : kind);
    assert.equal(next.star, false);
    assert.ok(next.updated > 0);
    assert.equal(result.kind, kind);
    assert.deepEqual(
      result,
      read(workspace({ activeId: next.id, agentProject: "" }, [next]), "get_active_note"),
    );
  }
  assert.equal(run(data, "create_note", { project: "Проект", title: "X" }).note.text, "# X\n\n");
  denied(data, "create_note", { project: "проЕкт", title: "X" }, "CONFLICT");
  const scoped = workspace({ groups: ["Проект", "проЕкт"] });
  assert.equal(run(scoped, "create_note", { project: "Проект", title: "X" }).note.group, "Проект");
  assert.equal(data.notes.length, 0);
});

test("writes require the same note version even across timestamp collisions and preserve other fields", () => {
  const data = workspace();
  const { id, revision } = read(data, "read_note", { id: "a" });
  const args = { id, revision, text: "Абзац" };
  const { note: next, result } = run(data, "append_note", args);
  assert.notEqual(next, data.notes[0]);
  assert.equal(next.text, data.notes[0].text + "\n\nАбзац");
  assert.ok(next.star && next.updated > data.notes[0].updated && Object.isFrozen(next));
  assert.notEqual(result.revision, revision);
  assert.deepEqual(read(workspace({}, [next]), "get_active_note"), result);
  denied(workspace({}, [next]), "append_note", args, "CONFLICT");
  denied(workspace({}, [{ ...data.notes[0] }]), "append_note", args, "CONFLICT");
  denied(data, "append_note", { ...args, id: "b" }, "CONFLICT");
  denied(data, "set_task_status", { id, revision: "old", line: 5, status: "done" }, "CONFLICT");
  denied(data, "edit_note", { id, revision: "old", oldText: "План", newText: "" }, "CONFLICT");
  const source = { ...data.notes[0] };
  const mutable = workspace({}, [source]);
  const before = read(mutable, "get_active_note");
  source.text += "!";
  denied(mutable, "append_note", { ...args, revision: before.revision }, "CONFLICT");
});

test("edits are exact and literal, including overlapping matches, dollar signs and CRLF", () => {
  const data = workspace({}, [note("a", "# A\r\n\r\naaa\r\n")]);
  const { id, revision } = read(data, "get_active_note");
  const edit = { id, revision, oldText: "aaa", newText: "$& $1" };
  assert.equal(run(data, "edit_note", edit).note.text, "# A\r\n\r\n$& $1\r\n");
  assert.equal(run(data, "edit_note", { ...edit, newText: "" }).note.text, "# A\r\n\r\n\r\n");
  denied(data, "edit_note", { ...edit, oldText: "aa" }, "AMBIGUOUS");
  denied(data, "edit_note", { ...edit, oldText: "AAA" }, "NOT_FOUND");
  assert.equal(run(data, "append_note", { id, revision, text: "X" }).note.text, "# A\r\n\r\naaa\r\n\r\nX");
});

test("task queries and status writes share Markdown line positions, including nested kanban items", () => {
  const text =
    "# Доска\r\n\r\n- [ ] Дубль\r\n  + [ ] Дубль <!-- ordn:doing -->  \r\n- [X] Готово\r\n\r\n~~~\r\n- [x] Код\r\n~~~";
  const data = workspace({}, [
    note("a", text, "Проект", { kind: "kanban" }),
    note("b", "# Холст\n\n- [ ] Пример", "Проект", { kind: "canvas" }),
  ]);
  const open = read(data, "get_tasks");
  assert.deepEqual(
    open.items.map(({ line, text, status }) => [line, text, status]),
    [
      [3, "Дубль", "todo"],
      [4, "Дубль", "doing"],
    ],
  );
  const { id, revision, line } = open.items[1];
  assert.equal(revision, read(data, "get_active_note").revision);
  const tasks = read(data, "get_tasks", { status: "all", id, limit: 1, offset: 1 });
  assert.equal(tasks.total, 3);
  assert.equal(tasks.nextOffset, 2);
  assert.equal(tasks.items[0].line, 4);
  for (const status of ["todo", "doing", "done"]) assert.equal(read(data, "get_tasks", { status }).total, 1);
  const { note: next } = run(data, "set_task_status", { id, revision, line, status: "done" });
  assert.equal(next.kind, "kanban");
  assert.equal(next.text, text.replace("+ [ ] Дубль <!-- ordn:doing -->", "+ [x] Дубль"));
  denied(data, "set_task_status", { id, revision, line: 8, status: "done" }, "NOT_FOUND");
  const canvas = read(data, "read_note", { id: "b" });
  for (const [tool, args] of [
    ["append_note", { text: "x" }],
    ["edit_note", { oldText: "Холст", newText: "x" }],
    ["set_task_status", { line: 3, status: "done" }],
  ])
    denied(data, tool, { id: canvas.id, revision: canvas.revision, ...args }, "FORBIDDEN");
});

test("strict request shape, exact IDs, enum values, ranges and bounded inputs", () => {
  const data = workspace();
  const { id, revision } = read(data, "get_active_note");
  for (const request of [
    null,
    {},
    [],
    { tool: "constructor", args: {} },
    { tool: "list_notes", args: [] },
    { tool: "list_notes", args: {}, extra: true },
    { tool: "list_notes", args: Object.create({ project: "x" }) },
  ])
    assert.throws(() => runAgentOperation(data, request), { code: "INVALID_ARGUMENTS" });
  for (const [tool, args] of [
    ["delete_note", { id }],
    ["get_active_note", { id }],
    ["list_projects", { limit: 1 }],
    ["list_notes", { project: "" }],
    ["list_notes", { project: null }],
    ["list_notes", { limit: 0 }],
    ["list_notes", { limit: 101 }],
    ["list_notes", { offset: -1 }],
    ["list_notes", { offset: 1.5 }],
    ["search_notes", { query: " " }],
    ["search_notes", { query: "a".repeat(257) }],
    ["read_note", {}],
    ["read_note", { id: 1 }],
    ["read_note", { id, fromLine: 0 }],
    ["read_note", { id, fromLine: 4, toLine: 3 }],
    ["read_note", { id, fromLine: 99 }],
    ["get_tasks", { status: "any" }],
    ["get_tasks", { id: null }],
    ["get_tasks", { limit: "2" }],
    ["create_note", { title: "X" }],
    ["create_note", { project: "../Проект", title: "X" }],
    ["create_note", { project: "Проект", title: "A\nB" }],
    ["create_note", { project: "Проект", title: " " }],
    ["create_note", { project: "Проект", title: "X", kind: "canvas" }],
    ["append_note", { id, text: "X" }],
    ["append_note", { id, revision, text: " " }],
    ["append_note", { id, revision, text: "\uD800" }],
    ["append_note", { id, revision, text: "x".repeat(65537) }],
    ["edit_note", { id, revision, oldText: "", newText: "X" }],
    ["edit_note", { id, revision, oldText: "План" }],
    ["set_task_status", { id, revision, line: 5, status: "open" }],
    ["set_task_status", { id, revision, line: -1, status: "todo" }],
  ])
    denied(data, tool, args, "INVALID_ARGUMENTS");
});
