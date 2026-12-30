import { test } from "node:test";
import assert from "node:assert/strict";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { buildGraph } from "../src/app/graph/index.js";
import { createLinkResolver, markdownLink, wikiLink } from "../src/app/internalLinks.js";
import { clickedLink, extras, livePreview, sourceMode } from "../src/app/live.js";
import { mathMarkdown } from "../src/app/math/syntax.js";
import { indexNote } from "../src/app/noteIndex.js";

const note = (id, name, group = "Проект", body = "") => ({ id, group, text: "# " + name + "\n\n" + body });
const outgoing = (notes) => [...buildGraph(notes).byId.get(notes[0].id).outgoing];

test("literal names win over wiki path and section syntax, including aliases and NFC", () => {
  const source = note("a", "Старт", "Дом", "[[ И\u0306ОГА#Поза | см. ]] [[Проект/Отчёт]]");
  const base = [source, note("b", "Йога"), note("c", "Отчёт")];
  assert.deepEqual(outgoing([...base, note("d", "Йога#Поза"), note("e", "Проект/Отчёт")]), ["d", "e"]);
  assert.deepEqual(outgoing(base), ["b", "c"]);
  assert.deepEqual(outgoing([source, note("f", "Отчёт", "Дом")]), []);
});

test("prefer local wiki duplicates, honor qualified paths, keep workspace order for ties", () => {
  const source = note("a", "Старт", "Дом", "[[План]] [[Проект/План#шаг|далее]]");
  const first = note("b", "План", "Архивы");
  const local = note("c", "план", "Дом");
  const other = note("d", "План");
  assert.deepEqual(outgoing([source, first, local, other, note("e", "План")]), ["c", "d"]);
  assert.deepEqual(outgoing([source, first, other]), ["b", "d"]);
  assert.deepEqual(outgoing([source, other, first]), ["d"]);
  const duplicate = note("e", "План", "Проект", "[[План]] [я](План.md) [[Проект/План]]");
  assert.deepEqual(buildGraph([other, duplicate]).edges, []);
});

test("resolve many links without rereading titles per link", () => {
  const notes = Array.from({ length: 1000 }, (_, i) => note(String(i), "Заметка " + i));
  let reads = 0;
  const resolve = createLinkResolver(notes, (n) => {
    reads++;
    return "Заметка " + n.id;
  });
  for (const n of notes) assert.equal(resolve(notes[0], wikiLink("Заметка " + n.id)), n);
  assert.equal(reads, notes.length);
});

test("relative Markdown resolves from the source folder only and decodes each URL once", () => {
  const source = note(
    "a",
    "Старт",
    "Дом",
    [
      "[1](./План.MD#этап) [2](../Моя%20папка/План%20А.md#часть)",
      "[3](<План Б.md>) [4](C%23.md) [5](Цель%2520.md)",
      "[нет](Чужая.md) [нет](../Нет/План.md) [нет](#План)",
    ].join("\n"),
  );
  const notes = [
    source,
    note("b", "План"),
    note("c", "План", "Дом"),
    note("d", "План А", "Моя папка"),
    note("e", "План Б", "Дом"),
    note("f", "C#", "Дом"),
    note("g", "Цель%20", "Дом"),
    note("h", "Чужая"),
  ];
  assert.deepEqual(outgoing(notes), ["c", "d", "e", "f", "g"]);
  const cached = indexNote(source);
  source.group = "Проект";
  assert.equal(indexNote(source), cached);
  assert.deepEqual(outgoing(notes), ["b", "d", "h"]);
});

test("resolve relative Markdown at the current depth, including children, siblings and other projects", () => {
  const source = note(
    "a",
    "Старт",
    "Проект/Отдел/Планы",
    [
      "[1](Черновики/Ещё/План.md) [2](.././План.md) [3](../../План.md)",
      "[4](../Идеи%20А/План.md#Шаги) [5](../../../Дом/Дети/План.md)",
      "[6](Временная/.././План.md) [7](../../../../Дом/Дети/Нет.md)",
    ].join("\n"),
  );
  const notes = [
    source,
    note("child", "План", "Проект/Отдел/Планы/Черновики/Ещё"),
    note("parent", "План", "Проект/Отдел"),
    note("root", "План"),
    note("sibling", "План", "Проект/Отдел/Идеи А"),
    note("away", "План", "Дом/Дети"),
    note("local", "План", source.group),
    note("escape", "Нет", "Дом/Дети"),
    note("literal", "Черновики/Ещё/План", source.group),
  ];
  assert.deepEqual(outgoing(notes), ["child", "parent", "root", "sibling", "away", "local"]);
  const cached = indexNote(source);
  source.group = "Проект";
  assert.equal(indexNote(source), cached);
  assert.deepEqual(outgoing(notes), ["root"]);
});

test("qualified wiki paths cannot be shadowed by a local subfolder, short titles survive moves", () => {
  const source = note(
    "a",
    "Старт",
    "Дом/Дети",
    "[[Проект/Идеи/План.md#Шаги|см.]] [[./Проект/Идеи/План]] [[../План]] [[Смета]]",
  );
  const target = note("unique", "Смета", "Дом/Дети");
  const notes = [
    source,
    note("child", "План", "Дом/Дети/Проект/Идеи"),
    note("full", "План", "Проект/Идеи"),
    note("parent", "План", "Дом"),
    target,
  ];
  assert.deepEqual(outgoing(notes), ["full", "child", "parent", "unique"]);
  const original = source.text;
  target.group = "Другой/Новый/Отдел";
  source.group = "Архив";
  assert.deepEqual(outgoing(notes), ["full", "unique"]);
  assert.equal(source.text, original);
});

test("reject external, absolute, malformed and non-note URLs without guessing a title", () => {
  for (const url of [
    "https://example.test/План.md",
    "file:///План.md",
    "mailto:План.md",
    "//example.test/План.md",
    "/Проект/План.md",
    "Папка//План.md",
    "C:\\План.md",
    "%2FПлан.md",
    "План.md?raw=1",
    "План.pdf",
    "План",
    "%zz.md",
    "#План.md",
    ".md",
  ])
    assert.equal(markdownLink(url), null, url);
  const source = note("a", "Старт");
  const resolve = createLinkResolver([source, note("b", "План")]);
  for (const url of ["../../Проект/План.md", "%2e%2e/../Проект/План.md", "../План.md"])
    assert.equal(resolve(source, markdownLink(url)), undefined, url);
});

test("only explicit visible destinations create edges, with both directions and no self-loops", () => {
  const a = note(
    "a",
    "Старт",
    "Проект",
    [
      "Текст #Текст Проект [[нет]] [[Старт]] [[#глава]] [я](Старт.md#глава)",
      "[[План|Текст]] [т](План.md) [внешняя [[Текст]]](https://example.test/Текст.md)",
      "![Текст](Текст.md) ![[Текст]] [т](Архив.md) [[Архив]]",
    ].join("\n"),
  );
  const b = note("b", "План", "Проект", "[назад](Старт.md)");
  const c = note("c", "Текст");
  const graph = buildGraph([a, b, c]);
  assert.deepEqual(graph.edges, [{ from: "a", to: "b", both: true }]);
  for (const field of ["neighbors", "incoming", "outgoing"]) {
    assert.deepEqual([...graph.byId.get("a")[field]], ["b"]);
    assert.deepEqual([...graph.byId.get("b")[field]], ["a"]);
    assert.equal(graph.byId.get("c")[field].size, 0);
  }
  assert.deepEqual(buildGraph([a, c]).edges, []);
  b.text = "# Новый план";
  assert.deepEqual(buildGraph([a, b, c]).edges, []);
});

test("live preview clicks and graph edges agree while editing and external links remain distinct", () => {
  const a = note(
    "a",
    "Старт",
    "Дом",
    [
      "[[ План#Шаг | см. ]] [https://example.test/](../Проект/План%20А.md#Шаг)",
      "[сайт [[План]]](https://example.test/План.md) ![alt [[План]]](План.md)",
      "$$",
      "[[План]] [файл](План.md)",
      "$$",
    ].join("\n"),
  );
  const notes = [a, note("b", "План", "Дом"), note("c", "План А")];
  const resolve = createLinkResolver(notes);
  const state = EditorState.create({
    doc: a.text,
    extensions: [markdown({ base: markdownLanguage, extensions: [extras, mathMarkdown] })],
  });
  const viewport = { from: 0, to: state.doc.length };
  const { decorations } = livePreview.create({ state, viewport, hasFocus: false });
  const clicks = [];
  let external;
  decorations.between(0, viewport.to, (from, to, { spec }) => {
    const attrs = spec.attributes;
    if (attrs?.["data-url"] && state.sliceDoc(from, to).startsWith("сайт")) external = attrs["data-url"];
    if (!attrs?.["data-wiki"] && !attrs?.["data-md"]) return;
    const el = {
      dataset: { wiki: attrs["data-wiki"], md: attrs["data-md"] },
      classList: { contains: () => false },
    };
    const event = { target: { closest: () => el } };
    const link = clickedLink(event, state);
    clicks.push(resolve(a, link).id);
    assert.equal(clickedLink({ ...event, altKey: true }, state), null);
    assert.equal(clickedLink(event, EditorState.create({ extensions: sourceMode.of(true) })), null);
    el.classList = { contains: (name) => name === "editing" };
    assert.equal(clickedLink(event, state), null);
    assert.deepEqual(clickedLink({ ...event, ctrlKey: true }, state), link);
  });
  assert.equal(external, "https://example.test/План.md");
  assert.deepEqual(clicks.sort(), ["b", "c"]);
  assert.deepEqual(clicks, outgoing(notes));
});

test("optional wiki extension respects an exact literal title first", () => {
  const origin = note("a", "Отчёт", "Работа", "[[Студия/План.md#Шаги]] [[Идея.md]]");
  const targets = [note("b", "План", "Студия"), note("c", "Идея")];
  assert.deepEqual(outgoing([origin, ...targets]), ["b", "c"]);
  assert.deepEqual(outgoing([origin, ...targets, note("d", "Идея.md")]), ["b", "d"]);
});

test("a hash in a nested folder and a slash in a section keep their literal meaning", () => {
  const origin = note("a", "Старт", "Дом", "[[Проект/C#/План.md#Шаги]] [[Смета#Стены/пол]]");
  const notes = [origin, note("b", "План", "Проект/C#"), note("c", "Смета"), note("d", "Проект/C")];
  assert.deepEqual(outgoing(notes), ["b", "c"]);
});
