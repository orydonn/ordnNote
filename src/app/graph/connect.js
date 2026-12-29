import { nameKey, title } from "../model.js";
import { buildGraph } from "./index.js";

function linkFor(nodes, target) {
  let address = target.name;
  const key = nameKey(address);
  if (nodes.some((node) => node.id !== target.id && nameKey(node.name) === key)) {
    address = target.group + "/" + target.name;
    // A qualified path can also be the literal title of another note.
    const path = nameKey(address);
    const conflict = nodes.some(
      (node) =>
        node.id !== target.id &&
        (nameKey(node.name) === path || nameKey(node.group + "/" + node.name) === path),
    );
    if (conflict) throw new Error("У нескольких заметок один адрес. Переименуйте одну из них.");
  }
  if (/[\[\]|\r\n]/.test(address)) throw new Error("В названии есть символы, недопустимые в ссылке.");
  return "[[" + address + "]]";
}

function appendLink(source, link) {
  let { text } = source;
  const eol = text.match(/\r?\n/)?.[0] ?? "\n";
  const tail = text.endsWith("\n") ? eol : "";
  // Keep the link from becoming the title, even after leading whitespace.
  if (!text.trim()) {
    if (text && !tail) text += eol;
    text += "# " + title(source);
  }
  if (!text.endsWith("\n")) text += eol;
  if (!/\n[ \t]*\r?\n$/.test(text)) text += eol;
  return text + link + tail;
}

export function planConnection(notes, fromId, toId) {
  const graph = buildGraph(notes);
  const source = notes.find((note) => note.id === fromId);
  const target = graph.byId.get(toId);
  if (!source || !target) throw new Error("Одна из заметок недоступна.");
  if (fromId === toId) throw new Error("Нельзя связать заметку с самой собой.");
  const before = graph.byId.get(fromId);
  if (before.outgoing.has(toId)) throw new Error("Такая ссылка уже есть.");

  const link = linkFor(graph.nodes, target);
  const text = appendLink(source, link);
  // Validate in context: an open Markdown block can swallow a valid link.
  const next = notes.map((note) => (note === source ? { ...note, text } : note));
  const after = buildGraph(next).byId.get(fromId);
  if (
    after.name !== before.name ||
    !after.outgoing.has(toId) ||
    after.outgoing.size !== before.outgoing.size + 1 ||
    [...before.outgoing].some((id) => !after.outgoing.has(id))
  )
    throw new Error("Не удалось добавить ссылку. Проверьте название и разметку в конце заметки.");
  return { text, link };
}
