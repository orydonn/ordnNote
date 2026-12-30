import { indexNote } from "../noteIndex.js";
import { title, doingSuffix, inGroup } from "../model.js";

const doingMark = " <!-- ordn:doing -->";
export { doingSuffix };
export const statuses = { todo: "К выполнению", doing: "В работе", done: "Готово" };
export const sourceName = title;

// Use the editor's Markdown grammar. In particular, indentation can start
// either a code block or a nested list depending on the preceding lines.
const parsed = new WeakMap();
export function readTasks(note) {
  const { text } = note;
  const cached = parsed.get(note);
  if (cached?.text === text) return cached.tasks;
  const tasks = [];
  if (!/\[[ xX]\]/.test(text)) return tasks;
  const source = sourceName(note);
  for (const { from, to, itemFrom, itemTo } of indexNote(note).markers) {
    const start = text.lastIndexOf("\n", from) + 1;
    const newline = text.indexOf("\n", to);
    let end = newline < 0 ? text.length : newline;
    if (text[end - 1] === "\r") end--;
    const rest = text.slice(to, end);
    const status = text[from + 1] !== " " ? "done" : doingSuffix.test(rest) ? "doing" : "todo";
    tasks.push({
      key: note.id + ":" + tasks.length,
      note,
      source,
      status,
      start,
      from,
      end,
      text: rest.replace(doingSuffix, "").trim(),
      // Moving just the first line of a complex item would orphan its contents.
      movable: itemTo <= (newline < 0 ? end : newline) && !text.slice(start, itemFrom).trim(),
    });
  }
  parsed.set(note, { text, tasks });
  return tasks;
}

// The workspace supplies unarchived notes. Keep their sidebar order and the
// original marker positions, including repeated labels and nested tasks.
export function projectTasks(notes, overview) {
  const open = { count: 0, groups: [] };
  const completed = { count: 0, groups: [] };
  for (const source of notes) {
    if (source.id === overview.id || source.kind === "canvas" || !inGroup(source.group, overview.group))
      continue;
    const subfolder = source.group.slice(overview.group.length + 1);
    for (const task of readTasks(source)) {
      const section = task.status === "done" ? completed : open;
      if (section.groups.at(-1)?.source !== source) {
        const name = subfolder ? subfolder + "/" + task.source : task.source;
        section.groups.push({ source, name, tasks: [] });
      }
      section.groups.at(-1).tasks.push(task);
      section.count++;
    }
  }
  return { open, completed };
}

function checked(status, original = "x") {
  return status === "done" ? (original === "X" ? "X" : "x") : " ";
}

function label(text) {
  if (/[\r\n]/.test(text)) throw new Error("Название задачи должно занимать одну строку.");
  if (doingSuffix.test(" " + text)) throw new Error("Для выбора статуса используйте кнопки под названием.");
  return text.trim();
}

// Replace only the checkbox and first-line label, retaining bullet/number,
// indentation, hard breaks, line endings and any continuation or child lists.
export function rewriteTask(task, { text = task.text, status = task.status }) {
  const { note, from, end } = task;
  const original = note.text;
  const rest = original.slice(from + 3, end).replace(doingSuffix, "");
  const before = rest.slice(0, rest.length - rest.trimStart().length) || " ";
  const after = task.text ? rest.slice(rest.trimEnd().length) : "";
  const box = "[" + checked(status, original[from + 1]) + "]";
  const suffix = status === "doing" ? doingMark : "";
  const name = text === task.text ? text : label(text);
  return original.slice(0, from) + box + before + name + suffix + after + original.slice(end);
}

export function appendTask(markdown, { text, status }) {
  const name = label(text);
  if (!name) throw new Error("Введите название задачи.");
  const eol = markdown.match(/\r?\n/)?.[0] ?? "\n";
  const line = "- [" + checked(status) + "] " + name + (status === "doing" ? doingMark : "");
  const tail = markdown.endsWith("\n") ? eol : "";
  const base = markdown || "# Задачи" + eol + eol;
  const adjacent = /(?:^|\n)- \[[ xX]\][ \t][^\n]*\n?$/.test(base);
  const separator = /\n[ \t]*\r?\n$/.test(base) ? "" : (tail ? "" : eol) + (adjacent ? "" : eol);
  const prefix = base + separator;
  const next = prefix + line + tail;
  // An unclosed fence or HTML block can swallow an appended task.
  if (indexNote({ text: next }).markers.at(-1)?.from !== prefix.length + 2)
    throw new Error("В конце заметки открыт блок разметки. Закройте его или выберите другую заметку.");
  return next;
}

export function removeTask(task) {
  if (!task.movable) throw new Error("Перенесите этот блок целиком в редакторе.");
  const { text } = task.note;
  const newline = text.indexOf("\n", task.end);
  return text.slice(0, task.start) + (newline < 0 ? "" : text.slice(newline + 1));
}
