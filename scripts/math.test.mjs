import { test } from "node:test";
import assert from "node:assert/strict";
import { CompletionContext, nextSnippetField, prevSnippetField } from "@codemirror/autocomplete";
import { history, undo } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { syntaxTree } from "@codemirror/language";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { extras, sourceMode } from "../src/app/live.js";
import {
  insertBlockMath,
  insertInlineMath,
  mathExtension,
  mathMarkdown,
  mathSource,
} from "../src/app/math/math.js";
import { renderMath } from "../src/app/math/preview.js";
import { maxLength } from "../src/app/math/syntax.js";

const language = markdown({ base: markdownLanguage, extensions: [extras, mathMarkdown], addKeymap: false });
function editor(doc, anchor = doc.length, head = anchor, extra = []) {
  const view = {
    state: EditorState.create({
      doc,
      selection: { anchor, head },
      extensions: [language, history(), mathExtension, extra],
    }),
    dispatch(tr) {
      view.state = tr.state;
    },
    get value() {
      return view.state.doc.toString();
    },
    get selection() {
      const { from, to } = view.state.selection.main;
      return view.state.sliceDoc(from, to);
    },
  };
  return view;
}

function formulas({ state }) {
  const found = [];
  for (const set of state.facet(EditorView.decorations)) {
    if (typeof set === "function") continue;
    set.between(0, state.doc.length, (from, to, decoration) => {
      if (decoration.spec.widget) found.push(state.sliceDoc(from, to));
    });
  }
  return found;
}

function complete(before, after = "", extra = [], explicit = false) {
  const { state } = editor(before + after, before.length, before.length, extra);
  return mathSource(new CompletionContext(state, before.length, explicit));
}

test("math spans are opaque to Markdown, including nested formatting and wiki syntax", () => {
  const view = editor("**$a_b * c * d$** и $[[x]]$ и $$x^2$$. Ещё $a$$b$.");
  assert.deepEqual(formulas(view), ["$a_b * c * d$", "$[[x]]$", "$$x^2$$", "$a$", "$b$"]);
  assert.match(syntaxTree(view.state).toString(), /StrongEmphasis\(EmphasisMark,InlineMath,EmphasisMark\)/);
  assert.doesNotMatch(syntaxTree(view.state).toString(), /WikiLink/);
});

test("code, escapes, prices and incomplete delimiters are literal", () => {
  for (const doc of [
    "`$x$`",
    "``$x$ + `x` ``",
    "`пример\n$$\nx\n$$\nконец`",
    "    $x$",
    "```js\n$$\n\\frac{1}{2}\n$$\n```",
    "~~~\n$x$\n~~~",
    "\\$x$",
    "\\$x\\$ и \\$5",
    "$5 и $10",
    "$20.00 / $50.00",
    "$x",
    "$x\n+ y$",
    "$$",
    "$$$",
    "$$\n\n$$",
    "$$\n```tex\n$$\n```",
    "$$$x$$$",
    "[ссылка](https://example.test/$a$)",
  ]) {
    assert.deepEqual(formulas(editor(doc)), [], doc);
  }
  assert.deepEqual(formulas(editor("\\\\$x$ и $a + \\$b$ после `$z$`")), ["$x$", "$a + \\$b$"]);
});

test("standalone display math can span lines, blank lines and Markdown-like symbols", () => {
  const tex = "$$\n\\begin{aligned}\na &= b \\\\\n\n- c &= d\n\\end{aligned}\n$$";
  const prefix = "До формулы\n";
  const doc = prefix + tex + "\nПосле формулы\n$$x\n+ y$$\n\n$$z$$";
  const view = editor(doc);
  assert.deepEqual(formulas(view), [tex, "$$x\n+ y$$", "$$z$$"]);
  assert.equal(view.value, doc);
  assert.doesNotMatch(syntaxTree(view.state).toString(), /BulletList/);
  const end = prefix.length + tex.length;
  view.dispatch(view.state.update({ changes: { from: end - 2, to: end } }));
  assert.ok(formulas(view).includes("$$z$$"));
  view.dispatch(view.state.update({ changes: { from: end - 2, insert: "$$" } }));
  assert.deepEqual(formulas(view), [tex, "$$x\n+ y$$", "$$z$$"]);
});

test("source mode toggles existing decorations without touching the Markdown", () => {
  const mode = new Compartment();
  const doc = "До $x^2$\n$$\ny\n$$\nПосле";
  const view = editor(doc, 0, 0, mode.of(sourceMode.of(false)));
  for (const raw of [false, true, false]) {
    const tr = view.state.update({ effects: mode.reconfigure(sourceMode.of(raw)) });
    assert.equal(tr.docChanged, false);
    view.dispatch(tr);
    assert.deepEqual(formulas(view), raw ? [] : ["$x^2$", "$$\ny\n$$"]);
    assert.equal(view.value, doc);
  }
});

test("bounds on TeX, macro expansion and the decorated window", () => {
  const huge = "x".repeat(maxLength + 1);
  assert.deepEqual(formulas(editor("$" + huge + "$")), []);
  assert.deepEqual(formulas(editor("$$" + huge + "$$")), []);
  assert.deepEqual(formulas(editor("$$\n" + "x\n".repeat(80) + "$$")), []);
  assert.equal(renderMath(huge, false), null);
  assert.equal(renderMath("\\def\\loop{\\loop}\\loop", true), null);
  const large = editor("Строка $x$.\n\n".repeat(10000));
  const count = formulas(large).length;
  assert.ok(count > 0 && count < 500);
});

test("KaTeX produces local HTML and MathML, rejects malformed input and disables trusted output", () => {
  const tex = "\\frac{1}{2}";
  const html = renderMath(tex, false);
  assert.match(html, /katex-mathml/);
  assert.match(html, /katex-html/);
  assert.doesNotMatch(html, /katex-display/);
  assert.match(renderMath(tex, true), /katex-display/);
  assert.equal(renderMath("\\frac{", false), null);
  for (const command of [
    "\\href{https://example.test}{x}",
    "\\includegraphics{https://example.test/x.png}",
    "\\htmlId{unsafe}{x}",
    "\\text{<script>alert(1)</script>}",
  ]) {
    assert.doesNotMatch(renderMath(command, false) ?? "", /<(a|img|script)\b|\bid="unsafe"/i);
  }
});

test("insert commands preserve surrounding text, put the caret inside and undo in one step", () => {
  for (const [command, expected, cursor] of [
    [insertInlineMath, "до $$после", 4],
    [insertBlockMath, "до \n$$\n\n$$\nпосле", 7],
  ]) {
    const view = editor("до после", 3);
    assert.equal(command(view), true);
    assert.equal(view.value, expected);
    assert.equal(view.state.selection.main.head, cursor);
    assert.equal(undo(view), true);
    assert.equal(view.value, "до после");
  }
  const inline = editor("до x^2 после", 3, 7);
  insertInlineMath(inline);
  assert.equal(inline.value, "до $x^2$ после");
  assert.equal(inline.selection, "x^2");
  const block = editor("a +\nb", 0, 5);
  insertBlockMath(block);
  assert.equal(block.value, "$$\na +\nb\n$$");
  assert.equal(block.selection, "a +\nb");
});

test("commands respect read-only state and avoid modifying code or nesting existing math", () => {
  for (const view of [
    editor("text", 2, 2, EditorState.readOnly.of(true)),
    editor("`code`", 3),
    editor("```js\ncode"),
    editor("    x"),
    editor("вот `x`", 0, 7),
    editor("$x$", 1),
  ]) {
    const before = view.state;
    assert.equal(insertInlineMath(view), false);
    assert.equal(insertBlockMath(view), false);
    assert.equal(view.state, before);
  }
});

test("completion works inside finished or unfinished formulas only", () => {
  for (const before of [
    "\\fr",
    "$x$ \\fr",
    "\\$\\fr",
    "`$\\fr",
    "```\n$\\fr",
    "~~~\n$$\n\\fr",
    "    $\\fr",
    "$\\\\",
    "$x\\_",
    "$x\\^",
    "$5 and \\fr",
    "$x\n\\fr",
    "$$\nx\n$$\n\\fr",
  ]) {
    assert.equal(complete(before), null, before);
  }
  assert.equal(complete("`$\\fr", "$`"), null);
  assert.equal(complete("$\\fr", "$", EditorState.readOnly.of(true)), null);
  for (const [before, after] of [
    ["$\\fr", ""],
    ["$\\fr", "$"],
    ["$$\n\\fr", "\n$$"],
    ["$$\n\\fr", ""],
    ["`x` $\\fr", "$"],
  ]) {
    const result = complete(before, after);
    assert.equal(result.from, before.length - 3);
    for (const label of ["\\frac", "\\sqrt", "\\sum", "\\int", "\\pow", "\\alpha", "\\pi"]) {
      assert.ok(
        result.options.some((option) => option.label === label && option.detail),
        label,
      );
    }
  }
  assert.equal(complete("$\\", "$").from, 1);
  assert.equal(complete("$x^", "$").options[0].label, "^{}");
  assert.equal(complete("$x_", "$").options[0].label, "_{}");
  assert.equal(complete("$x", "$", [], true).from, 2);
});

test("fraction snippet supports forward and backward field navigation, then releases Tab", () => {
  const view = editor("$\\fr$", 4);
  const { options, from } = complete("$\\fr", "$");
  const option = options.find((item) => item.label === "\\frac");
  option.apply(view, option, from, 4);
  assert.equal(view.value, "$\\frac{a}{b}$");
  assert.equal(view.selection, "a");
  view.dispatch(view.state.update(view.state.replaceSelection("125")));
  assert.ok(nextSnippetField(view));
  assert.equal(view.selection, "b");
  assert.ok(prevSnippetField(view));
  assert.equal(view.selection, "125");
  assert.ok(nextSnippetField(view));
  assert.ok(nextSnippetField(view));
  assert.equal(view.state.selection.main.head, view.value.length - 1);
  assert.equal(nextSnippetField(view), false);
});

test("every formula template inserts valid KaTeX", () => {
  const { options } = complete("$\\", "$");
  for (const option of options) {
    if (typeof option.apply !== "function") continue;
    const view = editor("$\\$", 2);
    option.apply(view, option, 1, 2);
    assert.ok(renderMath(view.value.slice(1, -1), false), option.label);
  }
});
