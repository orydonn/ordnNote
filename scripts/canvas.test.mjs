import { test } from "node:test";
import assert from "node:assert/strict";
import { exampleWorkspace } from "../src/app/model.js";
import { activeBoard, connector, excerpt, makeCard, maxZoom, readCanvas } from "../src/app/canvas/board.js";
import { documentFields, migrateBoards } from "../src/app/documents.js";
const { notes } = exampleWorkspace();

test("empty vault and personal notes start with an empty board, saved boards take precedence over demo", () => {
  const empty = readCanvas(undefined, []);
  assert.equal(empty.boards.length, 1);
  assert.deepEqual(activeBoard(empty).cards, []);
  assert.deepEqual(activeBoard(readCanvas(undefined, notes.slice(4))).cards, []);
  assert.deepEqual(readCanvas(empty, notes), empty);
});

test("studio demo stores note ids only, survives archive and reopens without adding cards", () => {
  const doc = readCanvas(undefined, notes);
  const { cards, edges } = activeBoard(doc);
  assert.deepEqual(
    cards.filter((c) => c.noteId).map((c) => c.noteId),
    ["n0", "n1", "n2", "n3"],
  );
  assert.equal(edges.length, 4);
  for (const card of cards.filter((c) => c.noteId)) {
    assert.ok(!("text" in card));
    assert.ok(!("title" in card));
  }
  assert.ok(!JSON.stringify(doc).includes("Домашняя студия"));
  const archived = readCanvas(JSON.parse(JSON.stringify(doc)), []);
  assert.deepEqual(archived, doc);
  assert.deepEqual(readCanvas(archived, notes), doc);
  const [partial] = readCanvas(undefined, [notes[0]]).boards;
  assert.equal(partial.cards.length, 2);
  assert.equal(partial.edges.length, 1);
});

test("invalid saved geometry, stale content, duplicate ids and dangling edges are repaired on read", () => {
  const bad = {
    active: "missing",
    boards: [
      null,
      {
        id: "a",
        name: "План",
        view: { x: Infinity, z: 99 },
        cards: [
          null,
          { id: "1", noteId: "n0", text: "outdated", x: NaN, y: "2", w: -1 },
          { id: "1" },
          { id: "2", text: "OK", color: "__proto__" },
        ],
        edges: [
          null,
          { id: "1", from: "1", to: "2" },
          { id: "bad", from: "x", to: "1" },
          { id: "self", from: "2", to: "2" },
          { id: "ok", from: "1", to: "2" },
          { id: "reverse", from: "2", to: "1" },
        ],
      },
      { id: "a" },
    ],
  };
  const clean = readCanvas(bad, notes);
  const b = activeBoard(clean);
  assert.equal(b.id, "a");
  assert.equal(clean.boards.length, 1);
  assert.deepEqual(b.view, { x: 0, y: 0, z: maxZoom });
  assert.equal(b.cards.length, 2);
  assert.equal(b.cards[0].x, 0);
  assert.equal(b.cards[0].text, undefined);
  assert.equal(b.cards[1].color, "amber");
  assert.deepEqual(
    b.edges.map((e) => e.id),
    ["ok"],
  );
  assert.deepEqual(readCanvas(clean, notes), clean);
});

test("excerpt strips task state, replaces wiki aliases and separates tags", () => {
  assert.equal(excerpt({ text: "# Имя\n\n- [ ] Работа <!-- ordn:doing -->" }).text, "Работа");
  assert.ok(excerpt(notes[0]).text.startsWith("Хочу разделить"));
  assert.equal(excerpt(notes[0]).tags, "#дом #интерьер");
  assert.deepEqual(excerpt({ text: "# Имя\n\n**См.** [[План|задачи]]" }), { text: "См. задачи", tags: "" });
});

test("curves meet horizontal and vertical borders for both directions and tolerate overlapping cards", () => {
  const a = makeCard("n1", -205, 107);
  const b = { ...a, x: 404 };
  const c = { ...a, y: 724 };
  assert.equal(connector(a, b).start.x, a.x + a.w);
  assert.equal(connector(a, b).end.x, b.x - 5);
  assert.equal(connector(b, a).end.x, a.x + a.w + 5);
  assert.equal(connector(a, c).start.y, a.y + a.h);
  assert.equal(connector(a, c).end.y, c.y - 5);
  assert.equal(connector(c, a).end.y, a.y + a.h + 5);
  assert.doesNotMatch(connector(a, a).d, /NaN|Infinity/);
  assert.ok(connector(a, { ...a, x: a.x + 100 }).mid.y < a.y);
  assert.ok(connector(a, { ...a, y: a.y + 80 }).mid.x > a.x + a.w);
});
test("new documents use unique titles and keep the original Markdown shape", () => {
  const existing = [{ text: "# холст" }, { text: "# Холст 2" }];
  const canvas = documentFields("canvas", existing);
  assert.equal(canvas.text, "# Холст 3\n\n");
  assert.deepEqual(JSON.parse(canvas.drawing).elements, []);
  assert.deepEqual(documentFields("kanban", existing), { kind: "kanban", text: "# Канбан\n\n" });
  assert.deepEqual(documentFields("markdown", existing), { text: "" });
});
test("migration keeps original board data, creates one document per valid board only once and has no partial result on failure", () => {
  const current = exampleWorkspace();
  assert.equal(migrateBoards(current), current);
  current.prefs.canvas = {
    boards: [
      { id: "a", name: "Карта" },
      { id: "b", name: "Карта" },
    ],
  };
  const before = structuredClone(current);
  assert.throws(
    () =>
      migrateBoards(current, (board) => {
        if (board.id === "b") throw new Error("failed");
      }),
    /failed/,
  );
  assert.deepEqual(current, before);
  const updated = migrateBoards(current, (board) => board.id);
  assert.deepEqual(
    updated.notes.slice(-2).map((n) => [n.text, n.drawing]),
    [
      ["# Карта\n\n", "a"],
      ["# Карта 2\n\n", "b"],
    ],
  );
  assert.deepEqual(updated.prefs.canvas, before.prefs.canvas);
  assert.equal(migrateBoards(updated), updated);
});
