import { buildGraph } from "./graph/index.js";
import { groupChain, inGroup, nameKey, title, validGroupPath, withTitle } from "./model.js";
import { readTasks, rewriteTask } from "./tasks/markdown.js";

const textLimit = 65536;
const pageLimit = 100;
const listFields = ["project", "limit", "offset"];
const editFields = ["id", "revision"];
const fields = {
  list_projects: [],
  list_notes: listFields,
  search_notes: ["query", ...listFields],
  read_note: ["id", "fromLine", "toLine"],
  get_active_note: [],
  get_selection: [],
  get_links: ["id"],
  get_tasks: ["id", "status", ...listFields],
  create_note: ["project", "title", "text", "kind"],
  append_note: [...editFields, "text"],
  edit_note: [...editFields, "oldText", "newText"],
  set_task_status: [...editFields, "line", "status"],
};
const writes = new Set(["create_note", "append_note", "edit_note", "set_task_status"]);
const taskStatuses = ["todo", "doing", "done"];

function fail(code, message) {
  throw Object.assign(new Error(message), { code });
}
function check(ok) {
  if (!ok) fail("INVALID_ARGUMENTS", "Некорректные параметры операции.");
}
function checkFields(value, allowed) {
  check(value && typeof value === "object" && !Array.isArray(value));
  const proto = Object.getPrototypeOf(value);
  check(proto === Object.prototype || proto === null);
  check(Reflect.ownKeys(value).every((key) => allowed.includes(key) && value[key] !== undefined));
}
function string(value, limit = textLimit) {
  check(typeof value === "string" && value.length <= limit && value.isWellFormed() && !value.includes("\0"));
  return value;
}
const positive = (value) => Number.isSafeInteger(value) && value > 0;
// Keep truncated source usable as exact oldText, including at a surrogate pair.
const prefix = (value, limit) => value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, "");
const clip = (value, limit) => (value.length > limit ? prefix(value, limit - 1) + "…" : value);

// Renderer edits replace note objects, even when two edits share a timestamp.
// Never persist the token or accept an updated timestamp as a revision.
const revisions = new WeakMap();
function revision(note) {
  const prior = revisions.get(note);
  if (prior?.text === note.text && prior.updated === note.updated && prior.group === note.group)
    return prior.token;
  const token = crypto.randomUUID();
  revisions.set(note, { text: note.text, updated: note.updated, group: note.group, token });
  return token;
}
function metadata(note) {
  return {
    id: note.id,
    title: clip(title(note), 256),
    project: note.group,
    kind: note.kind ?? "markdown",
    revision: revision(note),
  };
}

function page(rows, { limit = 50, offset = 0 }, describe) {
  check(positive(limit) && limit <= pageLimit && Number.isSafeInteger(offset) && offset >= 0);
  const items = [];
  let total = 0;
  for (const row of rows) {
    if (total >= offset && items.length < limit) items.push(describe(row));
    total++;
  }
  const next = offset + items.length;
  return { items, total, nextOffset: next < total ? next : null };
}

function* matches(notes, query) {
  // Match literally and keep the original offsets even for case mappings
  // such as İ, whose lowercase form occupies more UTF-16 code units.
  const pattern = new RegExp(query.replace(/[.*+?$^{}()|[\]\\]/g, "\\$&"), "iu");
  for (const note of notes) {
    const text = note.text.normalize("NFC");
    const at = text.search(pattern);
    if (at >= 0) yield { note, text, at };
  }
}
function search(notes, args) {
  const query = string(args.query, 256).trim().normalize("NFC");
  check(query);
  return page(matches(notes, query), args, ({ note, text, at }) => {
    const start = Math.max(0, at - 64);
    const snippet = text.slice(start, at + Math.min(query.length, 256) + 64).toWellFormed();
    return { ...metadata(note), snippet };
  });
}

// Keep original line endings so a returned range can be used verbatim in edit_note.
// Only retain offsets, even for documents with many thousands of lines.
function readNote(note, { fromLine = 1, toLine = Number.MAX_SAFE_INTEGER }) {
  check(positive(fromLine) && positive(toLine) && fromLine <= toLine);
  const { text } = note;
  let lineCount = 1,
    start = 0,
    end = text.length,
    lastBreak,
    lastLine;
  for (const match of text.matchAll(/\r\n?|\n/g)) {
    if (lineCount < fromLine) start = match.index + match[0].length;
    else if (lineCount === toLine) end = match.index;
    else if (lineCount < toLine && match.index - start <= textLimit) {
      lastBreak = match.index;
      lastLine = lineCount;
    }
    lineCount++;
  }
  check(fromLine <= lineCount);
  const truncated = end - start > textLimit;
  const partialLine = truncated && lastBreak === undefined;
  if (truncated && !partialLine) end = lastBreak;
  const last = truncated ? (lastLine ?? fromLine) : Math.min(toLine, lineCount);
  return {
    ...metadata(note),
    text: partialLine ? prefix(text.slice(start), textLimit) : text.slice(start, end),
    fromLine,
    toLine: last,
    lineCount,
    truncated,
    partialLine,
    nextLine: last < lineCount ? last + 1 : null,
  };
}

function selected(note, selection) {
  if (!selection || note.kind === "canvas") fail("NOT_FOUND", "Нет выделения в редакторе.");
  const { from, to, text } = selection;
  const doc = note.text.replace(/\r\n?/g, "\n");
  if (
    !Number.isSafeInteger(from) ||
    from < 0 ||
    !Number.isSafeInteger(to) ||
    to < from ||
    to > doc.length ||
    doc.slice(from, to) !== text
  )
    fail("CONFLICT", "Выделение не соответствует активной заметке.");
  return { ...metadata(note), from, to, text: prefix(text, textLimit), truncated: text.length > textLimit };
}

function links(notes, note) {
  // Resolve only within the permitted collection, including canvas card IDs.
  const { incoming, outgoing } = buildGraph(notes).byId.get(note.id);
  const byId = new Map(notes.map((n) => [n.id, n]));
  const describe = (ids) =>
    Array.from(ids)
      .slice(0, pageLimit)
      .map((id) => metadata(byId.get(id)));
  return {
    ...metadata(note),
    incoming: describe(incoming),
    outgoing: describe(outgoing),
    incomingTotal: incoming.size,
    outgoingTotal: outgoing.size,
    truncated: incoming.size > pageLimit || outgoing.size > pageLimit,
  };
}

function* tasks(notes, status) {
  for (const note of notes) {
    if (note.kind === "canvas") continue;
    let start = 0,
      line = 1;
    for (const task of readTasks(note)) {
      if (status === "open" ? task.status === "done" : status !== "all" && task.status !== status) continue;
      // Markers are in document order. Count each newline at most once.
      while (start < task.start) {
        start = note.text.indexOf("\n", start) + 1;
        line++;
      }
      yield { task, line };
    }
  }
}

function createNote(args, groups, scope) {
  const { project, kind = "markdown", text = "" } = args;
  const name = string(args.title, 256).trim();
  check(name && !/[\x00-\x1f]/.test(args.title));
  check(project && project.split("/").every((part) => part === part.trim()));
  check(kind === "markdown" || kind === "kanban");
  // A new leaf must not silently reuse a differently spelled parent. Never
  // reveal a similarly named folder outside the exact access scope.
  const paths = new Map(groupChain(project).map((path) => [nameKey(path), path]));
  for (const group of groups) {
    if (scope && !inGroup(group, scope)) continue;
    const requested = paths.get(nameKey(group));
    if (requested && requested !== group) fail("CONFLICT", "Используйте точное имя существующей папки.");
  }
  return {
    id: crypto.randomUUID(),
    group: project,
    text: withTitle("", name) + string(text),
    ...(kind === "kanban" && { kind }),
    star: false,
    updated: Date.now(),
  };
}

function editText(tool, note, args) {
  const { text } = note;
  if (note.kind === "canvas") fail("FORBIDDEN", "Изменение холстов запрещено.");
  check(string(args.revision, 128).trim());
  if (revision(note) !== args.revision) fail("CONFLICT", "Заметка изменилась. Прочитайте её заново.");
  if (tool === "append_note") {
    check(string(args.text).trim());
    const eol = text.match(/\r?\n/)?.[0] ?? "\n";
    const gap = !text || /\n[ \t]*\r?\n$/.test(text) ? "" : text.endsWith("\n") ? eol : eol + eol;
    return text + gap + args.text;
  }
  if (tool === "edit_note") {
    const { oldText, newText } = args;
    check(string(oldText).length);
    string(newText);
    const at = text.indexOf(oldText);
    if (at < 0) fail("NOT_FOUND", "Фрагмент не найден.");
    if (text.indexOf(oldText, at + 1) >= 0) fail("AMBIGUOUS", "Фрагмент встречается несколько раз.");
    return text.slice(0, at) + newText + text.slice(at + oldText.length);
  }
  check(positive(args.line) && taskStatuses.includes(args.status));
  let found;
  for (const { task, line } of tasks([note], "all")) {
    if (line > args.line) break;
    if (line !== args.line) continue;
    if (found) fail("AMBIGUOUS", "На строке несколько задач.");
    found = task;
  }
  if (!found) fail("NOT_FOUND", "На этой строке нет задачи.");
  return rewriteTask(found, { status: args.status });
}

export function runAgentOperation({ notes, prefs }, request, selection = null) {
  const { agentAccess: access, agentProject: scope = "", archived = [], groups = [] } = prefs ?? {};
  if (
    (access !== "read" && access !== "write") ||
    (scope !== "" && !validGroupPath(scope)) ||
    !Array.isArray(archived) ||
    !Array.isArray(groups)
  )
    fail("FORBIDDEN", "Доступ к заметкам отключён.");
  if (scope && !groups.includes(scope))
    fail("FORBIDDEN", "Разрешённая папка больше не существует. Проверьте настройки доступа.");
  checkFields(request, ["tool", "args"]);
  const { tool, args } = request;
  check(typeof tool === "string" && Object.hasOwn(fields, tool));
  if (writes.has(tool) && access !== "write") fail("FORBIDDEN", "Разрешено только чтение.");
  checkFields(args, fields[tool]);
  if (args.project !== undefined) {
    check(validGroupPath(string(args.project, 4096)));
    if (scope && !inGroup(args.project, scope)) fail("FORBIDDEN", "Нет доступа к проекту.");
  }
  const project = args.project ?? scope;
  // Validate each distinct path once, even when thousands of notes share it.
  const folders = new Map();
  function permitted(group) {
    if (!folders.has(group)) folders.set(group, validGroupPath(group) && (!project || inGroup(group, project)));
    return folders.get(group);
  }
  const hidden = new Set(archived);
  const visible = notes.filter((n) => !hidden.has(n.id) && permitted(n.group));
  function lookup(id) {
    const note = visible.find((n) => n.id === id);
    if (!note) fail("NOT_FOUND", "Документ не найден.");
    return note;
  }
  if (fields[tool].includes("id") && (tool !== "get_tasks" || args.id !== undefined))
    check(string(args.id, 60).trim());

  switch (tool) {
    case "list_projects": {
      const counts = new Map();
      for (const g of groups) if (permitted(g)) counts.set(g, 0);
      for (const note of visible) {
        for (const path of groupChain(note.group)) {
          if (permitted(path)) counts.set(path, (counts.get(path) ?? 0) + 1);
        }
      }
      const items = Array.from(counts)
        .slice(0, 500)
        .map(([project, count]) => ({ project, count }));
      return {
        result: { items, total: counts.size, nextOffset: null, truncated: items.length < counts.size },
      };
    }
    case "list_notes":
      return { result: page(visible, args, metadata) };
    case "search_notes":
      return { result: search(visible, args) };
    case "read_note":
      return { result: readNote(lookup(args.id), args) };
    case "get_active_note":
      return { result: metadata(lookup(prefs.activeId)) };
    case "get_selection":
      return { result: selected(lookup(prefs.activeId), selection) };
    case "get_links":
      return { result: links(visible, lookup(args.id)) };
    case "get_tasks": {
      const { status = "open" } = args;
      check(status === "open" || status === "all" || taskStatuses.includes(status));
      const rows = tasks(args.id === undefined ? visible : [lookup(args.id)], status);
      const result = page(rows, args, ({ task, line }) => ({
        ...metadata(task.note),
        line,
        status: task.status,
        text: clip(task.text, 1024),
        truncated: task.text.length > 1024,
      }));
      return { result };
    }
    case "create_note": {
      const note = Object.freeze(createNote(args, groups, scope));
      return { result: metadata(note), note };
    }
    case "append_note":
    case "edit_note":
    case "set_task_status": {
      const source = lookup(args.id);
      const text = editText(tool, source, args);
      const updated = Math.max(Date.now(), (source.updated ?? 0) + 1);
      const note = Object.freeze({ ...source, text, updated });
      return { result: metadata(note), note };
    }
  }
}
