import { test } from "node:test";
import assert from "node:assert/strict";
import { CompletionContext } from "@codemirror/autocomplete";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { createLinkResolver, wikiLink } from "../src/app/internalLinks.js";
import { extras } from "../src/app/live.js";
import { wikiSource } from "../src/app/wiki.js";

const source = wikiSource(() => [{ text: "# Свет и цвет\n\nТекст" }]);
function context(before, after = "") {
  const state = EditorState.create({
    doc: before + after,
    selection: { anchor: before.length },
    extensions: [markdown({ base: markdownLanguage, extensions: [extras] })],
  });
  return new CompletionContext(state, before.length, false);
}

function insert(ctx, result, index = 0) {
  const view = {
    state: ctx.state,
    dispatch(spec) {
      this.state = this.state.update(spec).state;
    },
  };
  const option = result.options[index];
  option.apply(view, option, result.from, ctx.pos);
  return view.state;
}

test("only complete an open wiki target outside code and escapes", () => {
  const ignored = [
    "[",
    "[[текст]",
    "[[текст]]",
    "[[с|",
    "[[с\n",
    "\\[[",
    "`[[",
    "    [[",
    "```js\n[[",
    "~~~\n[[",
  ];
  for (const before of ignored) {
    assert.equal(source(context(before)), null, before);
  }
  assert.equal(source(context("`[[с", "`")), null);
  for (const before of ["[[", "`код` [[", "[[Свет]] и [[", "# План [["]) {
    assert.equal(source(context(before)).from, before.length);
  }
});

test("read fresh titles and omit duplicate and unrepresentable targets", () => {
  let notes = [{ text: "# План" }, { text: "# план" }, { text: "A|B" }, { text: "C]]" }];
  const complete = wikiSource(() => notes);
  assert.deepEqual(
    complete(context("[[")).options.map((o) => o.label),
    ["План"],
  );
  notes = [{ text: "# New title\n\nBody" }];
  assert.deepEqual(
    complete(context("[[")).options.map((o) => o.label),
    ["New title"],
  );
});

test("complete once, preserve adjacent text and aliases, and place the cursor after the link", () => {
  for (const tail of ["", "]", "]]", "ет]]", "ет|подпись]]"]) {
    const ctx = context("До [[св", tail + " после [[Ещё]]");
    const state = insert(ctx, source(ctx));
    const prefix = "До [[Свет и цвет" + (tail.includes("|") ? "|подпись" : "") + "]]";
    assert.equal(state.doc.toString(), prefix + " после [[Ещё]]");
    assert.equal(state.selection.main.head, prefix.length);
  }
});

test("suggest nested paths for duplicate titles and keep short links for unique titles", () => {
  const notes = [
    { group: "Проект/Этаж/Кухня", text: "# План" },
    { group: "Проект/Этаж/Холл", text: "# план" },
    { group: "Проект/Этаж", text: "# Смета" },
  ];
  const complete = wikiSource(() => notes);
  const resolve = createLinkResolver(notes);
  const ctx = context("[[пл", "ан|см.]]");
  const result = complete(ctx);
  assert.deepEqual(result.options.map((o) => o.detail), notes.map((n) => n.group));
  assert.equal(result.validFor("Проект/"), false);
  const expected = ["Проект/Этаж/Кухня/План", "Проект/Этаж/Холл/план", "Смета"];
  for (const [i, address] of expected.entries()) {
    const text = insert(ctx, result, i).doc.toString();
    assert.equal(text, "[[" + address + "|см.]]");
    assert.equal(resolve(notes[0], wikiLink(text.slice(2, -2))), notes[i]);
  }
  const path = context("[[Проект/Этаж/См");
  const byPath = complete(path);
  assert.equal(byPath.options[2].label, "Проект/Этаж/Смета");
  assert.equal(insert(path, byPath, 2).doc.toString(), "[[Проект/Этаж/Смета]]");
  assert.equal(byPath.validFor("См"), false);
});

test("never offer a qualified address that would resolve to another note", () => {
  const notes = [
    { group: "Проект/Дом", text: "# План" },
    { group: "Проект/Сад", text: "# План" },
    { group: "Другое", text: "# Проект/Дом/План" },
    { group: "Проект/А|Б", text: "# План" },
  ];
  const ctx = context("[[");
  const result = wikiSource(() => notes)(ctx);
  assert.deepEqual(result.options.map((o) => o.detail), ["Проект/Сад", "Другое"]);
  assert.equal(insert(ctx, result).doc.toString(), "[[Проект/Сад/План]]");
});
