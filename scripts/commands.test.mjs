import { test } from "node:test";
import assert from "node:assert/strict";
import { EditorState, EditorSelection } from "@codemirror/state";
import { history, undo } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import {
  bold,
  italic,
  strike,
  inlineCode,
  link,
  heading,
  quote,
  toggleTask,
  toggleBullet,
  toggleNumbered,
  formattingKeys,
} from "../src/app/commands.js";

function editor(doc, anchor = doc.length, head = anchor) {
  let state = EditorState.create({
    doc,
    selection: { anchor, head },
    extensions: [history(), markdown({ base: markdownLanguage, addKeymap: false })],
  });
  return {
    run(command) {
      const action =
        typeof command === "string" ? formattingKeys.find((b) => b.key === command).run : command;
      return action({
        state,
        dispatch(tr) {
          state = tr.state;
        },
      });
    },
    get value() {
      return state.doc.toString();
    },
    get caret() {
      return state.selection.main.head;
    },
    get selection() {
      const { from, to } = state.selection.main;
      return state.sliceDoc(from, to);
    },
  };
}

test("inline commands preserve the selected text and trim trailing space", () => {
  for (const [command, mark] of [
    [bold, "**"],
    [italic, "*"],
    [strike, "~~"],
    [inlineCode, "`"],
  ]) {
    const view = editor("Идея проекта", 0, 5);
    assert.ok(view.run(command));
    assert.equal(view.value, mark + "Идея" + mark + " проекта");
    assert.equal(view.selection, "Идея");
    assert.ok(view.run(command));
    assert.equal(view.value, "Идея проекта");
    assert.equal(view.selection, "Идея");
    const empty = editor("");
    empty.run(command);
    assert.equal(empty.caret, mark.length);
    empty.run(command);
    assert.equal(empty.value, "");
  }
});

test("emphasis can be removed independently inside a nested range", () => {
  const view = editor("текст", 0, 5);
  view.run("Mod-b");
  view.run("Mod-i");
  assert.equal(view.value, "***текст***");
  view.run("Mod-i");
  assert.equal(view.value, "**текст**");
  view.run("Mod-b");
  assert.equal(view.value, "текст");
});

test("two cursors in one span never duplicate its content", () => {
  const state = EditorState.create({
    doc: "**текст**",
    selection: EditorSelection.create([EditorSelection.cursor(3), EditorSelection.cursor(5)]),
    extensions: [EditorState.allowMultipleSelections.of(true), markdown({ base: markdownLanguage })],
  });
  assert.ok(
    bold({
      state,
      dispatch(tr) {
        assert.equal(tr.newDoc.toString(), "текст");
      },
    }),
  );
});

test("link places the cursor in the destination or inside an empty label", () => {
  const view = editor("Сайт", 0, 4);
  view.run(link);
  assert.equal(view.value, "[Сайт]()");
  assert.equal(view.caret, 7);
  view.run(link);
  assert.equal(view.value, "Сайт");
  const empty = editor("");
  empty.run(link);
  assert.equal(empty.value, "[]()");
  assert.equal(empty.caret, 1);
});

test("block commands apply to selected lines only, and undo is atomic", () => {
  for (const [command, expected] of [
    [toggleBullet, "- a\n- b\nc"],
    [toggleNumbered, "1. a\n2. b\nc"],
    [quote, "> a\n> b\nc"],
    [heading, "## a\n## b\nc"],
  ]) {
    const view = editor("a\nb\nc", 0, 4);
    view.run(command);
    assert.equal(view.value, expected);
    assert.ok(view.run(undo));
    assert.equal(view.value, "a\nb\nc");
  }
});

test("task toggle cycles while preserving indentation and text", () => {
  const view = editor("  - Книга");
  for (const expected of ["  - [ ] Книга", "  - [x] Книга", "  Книга"]) {
    assert.ok(view.run(toggleTask));
    assert.equal(view.value, expected);
    assert.equal(view.caret, expected.length);
  }
});

test("Enter continues and then exits lists, tasks and quotes", () => {
  for (const [line, next] of [
    ["- пункт", "- "],
    ["* пункт", "* "],
    ["9. пункт", "10. "],
    ["2. [x] дело", "3. [ ] "],
    ["- [ ] дело", "- [ ] "],
    ["- [x] дело", "- [ ] "],
    ["> цитата", "> "],
  ]) {
    const view = editor(line);
    assert.ok(view.run("Enter"));
    assert.equal(view.value, line + "\n" + next);
    assert.ok(view.run("Enter"));
    assert.equal(view.value, line + "\n");
    assert.equal(view.caret, view.value.length);
  }
  const empty = editor("- [ ] ");
  assert.ok(empty.run("Backspace"));
  assert.equal(empty.value, "");
  const bare = editor("- [ ]");
  assert.ok(bare.run("Enter"));
  assert.equal(bare.value, "");
});

test("Enter leaves ordinary paragraphs and fenced code to the default keymap", () => {
  for (const doc of ["Текст", "```\n> ", "```\n- пункт"]) {
    const view = editor(doc);
    assert.equal(view.run("Enter"), false);
    assert.equal(view.value, doc);
  }
});

test("task commands leave no orphan status comments and Enter keeps the original status", () => {
  const text = "- [ ] Работа";
  const suffix = " <!-- ordn:doing -->";
  const view = editor(text + suffix, text.length);
  assert.ok(view.run("Enter"));
  assert.equal(view.value, text + suffix + "\n- [ ] ");
  const ordered = editor("1. [ ] Работа" + suffix, text.length + 1);
  assert.ok(ordered.run("Enter"));
  assert.equal(ordered.value, "1. [ ] Работа" + suffix + "\n2. [ ] ");
  const single = editor(text + suffix, 6);
  assert.ok(single.run(toggleTask));
  assert.equal(single.value, "- [x] Работа");
});
