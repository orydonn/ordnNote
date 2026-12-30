import test from "node:test";
import assert from "node:assert/strict";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { extras, livePreview, sourceMode } from "../src/app/live.js";
import { working } from "../src/app/tasks/progress.js";

function editor(doc, source = false) {
  return EditorState.create({
    doc,
    extensions: [markdown({ base: markdownLanguage, extensions: [extras] }), sourceMode.of(source)],
  });
}

function widgets(state, to = state.doc.length) {
  const viewport = { from: 0, to };
  const { decorations } = livePreview.create({ state, viewport, hasFocus: true });
  const result = [];
  decorations.between(0, to, (from, end, { spec }) => {
    if (spec.widget) result.push(spec.widget);
  });
  return result;
}

test("a heading counts only adjacent Markdown lists, including nested and numbered tasks", () => {
  const state = editor(
    [
      "## План ##",
      "",
      "- [X] Готово",
      "  + [ ] Проверить",
      "- Обычный пункт",
      "  ~~~",
      "  - [x] Код",
      "  ~~~",
      "",
      "1. [ ] Продолжить",
      "",
      "## Текст",
      "Абзац",
      "",
      "- [x] Отдельно",
      "",
      "```md",
      "## Пример",
      "- [x] Код",
      "```",
      "",
      "## Потом",
      "- [ ] Записать",
    ].join("\n"),
  );
  const counts = widgets(state)
    .filter((w) => w.total)
    .map((w) => [w.done, w.total]);
  assert.deepEqual(counts, [
    [1, 3],
    [0, 1],
  ]);
});

test("progress includes offscreen tasks and is reused on selection changes only", () => {
  const state = editor("## План\n- [ ] Проверить\n- [x] Готово");
  const heading = (s) => widgets(s, s.doc.line(1).to).find((w) => w.total);
  const first = heading(state);
  assert.equal(first.done, 1);
  assert.equal(first.total, 2);
  assert.equal(heading(state.update({ selection: { anchor: 4 } }).state), first);
  const from = state.doc.line(2).from + 3;
  assert.equal(heading(state.update({ changes: { from, to: from + 1, insert: "x" } }).state).done, 2);
});

test("only real unchecked status comments become badges and remain editable", () => {
  const doc = [
    "## План",
    "- [ ] Первый <!-- ordn:doing -->  ",
    "- [X] Второй <!-- ordn:doing -->",
    "- [ ] Третий <!-- ordn:doing --> после",
    "- [ ] `Код <!-- ordn:doing -->",
    "  ещё код`",
  ].join("\n");
  const state = editor(doc);
  const live = widgets(state);
  assert.equal(live.filter((w) => w === working).length, 1);
  assert.equal(live.filter((w) => w.doing).length, 1);
  const editing = state.update({ selection: { anchor: doc.indexOf("ordn:doing") } }).state;
  assert.ok(!widgets(editing).includes(working));
  assert.deepEqual(widgets(editor(doc, true)), []);
  assert.equal(editing.doc.toString(), doc);
});
