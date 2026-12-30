import { test } from "node:test";
import assert from "node:assert/strict";
import { indexNote } from "../src/app/noteIndex.js";

test("index real titles and task offsets while skipping code, escaped syntax and LaTeX", () => {
  const text =
    "[[Первый|1]] `[[Код]]` $[[x]]$\r\n\r\n- [ ] [[Второй]]\r\n\r\n```md\r\n- [ ] [[Образец]]\r\n```";
  const note = { text };
  const scan = indexNote(note);
  assert.deepEqual([...scan.keys], ["первый", "второй"]);
  assert.equal(scan.markers.length, 1);
  assert.equal(text.slice(scan.markers[0].from, scan.markers[0].to), "[ ]");
  assert.equal(indexNote(note), scan);
  note.text = "[[Новый]]";
  assert.deepEqual([...indexNote(note).keys], ["новый"]);
});

test("index Markdown-only links and invalidate cached targets on edits", () => {
  const note = { text: '[метка](../Мои%20заметки/План%20А.md#Сегодня "Подсказка")' };
  const scan = indexNote(note);
  assert.deepEqual(scan.links, [{ kind: "markdown", folders: ["..", "Мои заметки"], target: "План А" }]);
  assert.equal(indexNote(note), scan);
  note.text = "[текст](Файл%zz.md)";
  assert.deepEqual(indexNote(note).links, []);
});

test("ignore both link forms in code, images, escapes and math without shifting CRLF task offsets", () => {
  const text = [
    "\\[[A]] \\[т](A.md) `[[A]] [т](A.md)` $[[A]] [т](A.md)$",
    "![[A]] ![alt [[A]]](A.md) ![alt [т](A.md)](A.md)",
    "",
    "    [[A]] [т](A.md)",
    "",
    "~~~md",
    "[[A]] [т](A.md)",
    "~~~",
    "",
    "$$",
    "[[A]] [т](A.md)",
    "",
    "- [ ] [[A]]",
    "$$",
    "",
    "- [x] [т](B.md) [[C#раздел|Подпись]]",
  ].join("\r\n");
  const { links, markers } = indexNote({ text });
  assert.deepEqual(links, [
    { kind: "markdown", folders: [], target: "B" },
    { kind: "wiki", target: "C#раздел" },
  ]);
  assert.equal(markers.length, 1);
  assert.equal(text.slice(markers[0].from, markers[0].to), "[x]");
});
