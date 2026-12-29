import { test } from "node:test";
import assert from "node:assert/strict";
import { CompletionContext } from "@codemirror/autocomplete";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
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
    const { from, options } = source(ctx);
    const view = {
      state: ctx.state,
      dispatch(spec) {
        this.state = this.state.update(spec).state;
      },
    };
    options[0].apply(view, options[0], from, ctx.pos);
    const prefix = "До [[Свет и цвет" + (tail.includes("|") ? "|подпись" : "") + "]]";
    assert.equal(view.state.doc.toString(), prefix + " после [[Ещё]]");
    assert.equal(view.state.selection.main.head, prefix.length);
  }
});
