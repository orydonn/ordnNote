import { test } from "node:test";
import assert from "node:assert/strict";
import { planConnection } from "../src/app/graph/connect.js";
import { buildGraph } from "../src/app/graph/index.js";
import { title } from "../src/app/model.js";

const note = (id, text, group = "Проект") => Object.freeze({ id, text, group });
const target = note("b", "# Цель");

test("a connection adds only the requested direction and leaves all notes unchanged", () => {
  const source = note("a", "# Начало\n\n[[Другая]]  ");
  const notes = Object.freeze([source, note("b", "# Цель\n\n[[Начало]]"), note("c", "# Другая")]);
  const plan = planConnection(notes, "a", "b");
  assert.deepEqual(plan, { text: "# Начало\n\n[[Другая]]  \n\n[[Цель]]", link: "[[Цель]]" });
  assert.deepEqual(planConnection(notes, "a", "b"), plan);
  const next = [note("a", plan.text), ...notes.slice(1)];
  const graph = buildGraph(next);
  assert.deepEqual(graph.byId.get("a").outgoing, new Set(["c", "b"]));
  assert.deepEqual(graph.byId.get("b").outgoing, new Set(["a"]));
  assert.throws(() => planConnection(next, "a", "b"), /уже/);
});

test("the link starts a paragraph and preserves existing whitespace, EOL and final newline", () => {
  for (const [prefix, suffix] of [
    ["Начало", "\n\n[[Цель]]"],
    ["# А\n", "\n[[Цель]]\n"],
    ["# А\n\n\n", "[[Цель]]\n"],
    ["# А\r\nТекст", "\r\n\r\n[[Цель]]"],
    ["# А\r\n", "\r\n[[Цель]]\r\n"],
    ["# А\r\n \t\r\n", "[[Цель]]\r\n"],
    ["# А\n    ", "\n[[Цель]]"],
  ]) {
    const { text } = planConnection([note("a", prefix), target], "a", "b");
    assert.equal(text, prefix + suffix);
  }
});

test("empty sources retain the untitled name and incoming links", () => {
  for (const prefix of ["", "    ", "\r\n\t", "\r\n"]) {
    const source = note("a", prefix);
    const other = note("c", "# Другая\n\n[[Без названия]]");
    const { text } = planConnection([source, target, other], "a", "b");
    assert.ok(text.startsWith(prefix));
    assert.equal(title({ text }), title(source));
    if (!prefix) assert.equal(text, "# Без названия\n\n[[Цель]]");
    const graph = buildGraph([note("a", text), target, other]);
    assert.ok(graph.byId.get("a").incoming.has("c"));
    assert.ok(graph.byId.get("a").outgoing.has("b"));
  }
});

test("missing endpoints, self-links and already resolved aliases are rejected", () => {
  const notes = [note("a", "# А\n\n[[ цель |подпись]]"), target];
  assert.throws(() => planConnection(notes, "x", "b"), /недоступна/);
  assert.throws(() => planConnection(notes, "a", "x"), /недоступна/);
  assert.throws(() => planConnection(notes, "a", "a"), /самой собой/);
  assert.throws(() => planConnection(notes, "a", "b"), /уже/);
});

test("literal examples are harmless but an open block cannot receive a link", () => {
  const examples = "# А\n\n`[[Цель]]`\n\n~~~md\n[[Цель]]\n~~~";
  assert.equal(planConnection([note("a", examples), target], "a", "b").link, "[[Цель]]");
  for (const block of ["```js\nfoo()", "~~~", "<!--", "<pre>\nтекст"]) {
    const notes = [note("a", "# А\n\n" + block), target];
    assert.throws(() => planConnection(notes, "a", "b"), /разметку/);
  }
});

test("ambiguous addresses are rejected even if the resolver would pick the first match", () => {
  const notes = [note("a", "# А"), note("b", "# Йога"), note("c", "# и\u0306ога", "ПРОЕКТ")];
  for (const id of ["b", "c"]) assert.throws(() => planConnection(notes, "a", id), /один адрес/);
  const conflict = [note("a", "# А"), target, note("c", "# Цель", "Дом"), note("d", "# Проект/Цель")];
  assert.throws(() => planConnection(conflict, "a", "b"), /один адрес/);
});

test("a Markdown link blocks only its resolved target, leaving other folders addressable", () => {
  const source = note("a", "# А\n\n[подпись](Цель.md)");
  const other = note("c", "# Цель", "Дом");
  const notes = [source, other, target];
  assert.throws(() => planConnection(notes, "a", "b"), /уже/);
  const plan = planConnection(notes, "a", "c");
  assert.deepEqual(plan, { text: source.text + "\n\n[[Дом/Цель]]", link: "[[Дом/Цель]]" });
  const next = [note("a", plan.text), target, other];
  assert.deepEqual(buildGraph(next).byId.get("a").outgoing, new Set(["b", "c"]));
  assert.throws(() => planConnection(next, "a", "c"), /уже/);
});

test("literal titles keep their punctuation when the graph can resolve them", () => {
  for (const name of ["C#", "Свет / тень", "Цель (2)"]) {
    const notes = [note("a", "# Начало"), note("b", "# " + name)];
    assert.equal(planConnection(notes, "a", "b").link, "[[" + name + "]]");
  }
});

test("a connection selects the requested nested duplicate without changing existing relative links", () => {
  const source = note("a", "# Начало\n\n[рядом](../Кухня/План.md)", "Проект/Этаж/Двери");
  const local = note("b", "# План", "Проект/Этаж/Кухня");
  const other = note("c", "# План", "Дом/Этаж/Кухня");
  const notes = [source, local, other];
  assert.throws(() => planConnection(notes, "a", "b"), /уже/);
  const { text, link } = planConnection(notes, "a", "c");
  assert.equal(link, "[[Дом/Этаж/Кухня/План]]");
  assert.equal(text, source.text + "\n\n" + link);
  const graph = buildGraph([{ ...source, text }, local, other]);
  assert.deepEqual(graph.byId.get("a").outgoing, new Set(["b", "c"]));
});

test("unsafe or unrepresentable titles cannot inject links or turn into aliases", () => {
  for (const name of ["А|Б", "А[Б]", "А]] [[Б", "А\rБ", "Я".repeat(1100)]) {
    const notes = [note("a", "# Начало"), note("b", "# " + name), note("c", "# Б")];
    assert.throws(() => planConnection(notes, "a", "b"), /ссылк/);
  }
});
